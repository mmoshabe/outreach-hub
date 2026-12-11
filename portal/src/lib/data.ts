import "server-only";
import { composite, isId, query, soqlString } from "./salesforce";
import type { User } from "./session";

// Everything here reads and writes Salesforce, the single record. The portal stores nothing of its own.
export const PROPERTY = "Porto Verde FC";
const PROPERTY_KEY = "porto-verde-fc";
const CLAIM_DAYS = 60;

export type Signal = { signal: string; text: string; url?: string };
export type Brand = {
  Id: string; Name: string; Website_Domain__c: string | null; Industry: string | null;
  Prospect_Score__c: number | null; Prospect_Signals__c: string | null; Prospect_Conflict__c: string | null;
  Sales_Rep__c: string | null; Claimed_On__c: string | null; Last_Outreach__c: string | null;
  Contacts?: { totalSize: number; records: Contact[] } | null;
};
export type Contact = { Id: string; Name: string; Title: string | null; Email: string | null };
export type Task = {
  Id: string; Subject: string; Status: string; Priority: string; CreatedDate: string; ActivityDate: string | null;
  Description: string | null; Outreach_Status__c: string | null; Reply_Outcome__c: string | null; Lead_Angle__c: string | null;
  Who: { Name: string } | null; Account: { Id: string; Name: string; Sales_Rep__c: string | null } | null;
};
export type Deal = { Id: string; Name: string; StageName: string; Draft_Status__c: string | null };

const BRAND_FIELDS = "Id, Name, Website_Domain__c, Industry, Prospect_Score__c, Prospect_Signals__c, Prospect_Conflict__c, " +
  "Sales_Rep__c, Claimed_On__c, Last_Outreach__c";
const TASK_FIELDS = "Id, Subject, Status, Priority, CreatedDate, ActivityDate, Description, Outreach_Status__c, " +
  "Reply_Outcome__c, Lead_Angle__c, Who.Name, Account.Id, Account.Name, Account.Sales_Rep__c";
const STOPPED = "Duplicate approach stopped";

export function parseSignals(raw: string | null): Signal[] {
  return (raw || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^\[([^\]]+)\]\s*(.*?)(?:\s*\((https?:\/\/[^)\s]+)\))?$/);
    return m ? { signal: m[1], text: m[2], url: m[3] } : { signal: "note", text: l };
  });
}

export const daysSince = (d: string | null) => (d ? Math.floor((Date.now() - Date.parse(d)) / 86400000) : Infinity);

/** Who currently holds a brand, if anyone (a claim lapses after 60 days without outreach). */
export function holder(b: Brand): string | null {
  if (!b.Sales_Rep__c) return null;
  return daysSince(b.Last_Outreach__c ?? b.Claimed_On__c) < CLAIM_DAYS ? b.Sales_Rep__c : null;
}

export async function brands(): Promise<Brand[]> {
  return query<Brand>(`SELECT ${BRAND_FIELDS}, (SELECT Id FROM Contacts) FROM Account ` +
    "WHERE Prospect_Score__c != null ORDER BY Prospect_Score__c DESC, Name");
}

export async function brand(id: string) {
  if (!isId(id)) return null;
  const [b] = await query<Brand>(`SELECT ${BRAND_FIELDS}, (SELECT Id, Name, Title, Email FROM Contacts ORDER BY Name) ` +
    `FROM Account WHERE Id = ${soqlString(id)}`);
  if (!b) return null;
  const [deals, tasks] = await Promise.all([
    query<Deal>(`SELECT Id, Name, StageName, Draft_Status__c FROM Opportunity WHERE AccountId = ${soqlString(id)} ` +
      `AND Property__c = ${soqlString(PROPERTY)} ORDER BY CreatedDate DESC`),
    query<Task>(`SELECT ${TASK_FIELDS} FROM Task WHERE AccountId = ${soqlString(id)} ORDER BY CreatedDate DESC LIMIT 50`),
  ]);
  return { brand: b, deal: deals[0] ?? null, tasks };
}

/** Outreach tasks on sponsorship deals: one rep's, or everyone's for the manager. */
export async function outreach(user: User): Promise<Task[]> {
  const mine = user.role === "rep" ? ` AND Account.Sales_Rep__c = ${soqlString(user.rep!)}` : "";
  return query<Task>(`SELECT ${TASK_FIELDS} FROM Task WHERE What.Type = 'Opportunity'${mine} ` +
    `AND (NOT Subject LIKE '${STOPPED}%') ORDER BY CreatedDate DESC LIMIT 200`);
}

export async function team() {
  const [claimed, tasks, stopped] = await Promise.all([
    query<Brand>(`SELECT ${BRAND_FIELDS} FROM Account WHERE Sales_Rep__c != null AND Prospect_Score__c != null`),
    query<Task>(`SELECT ${TASK_FIELDS} FROM Task WHERE Outreach_Status__c != null ORDER BY CreatedDate DESC LIMIT 2000`),
    query<Task>(`SELECT ${TASK_FIELDS} FROM Task WHERE Subject LIKE '${STOPPED}%' ORDER BY CreatedDate DESC LIMIT 200`),
  ]);
  return { claimed, tasks, stopped };
}

export type ClaimResult = { ok: boolean; message: string };

/** The same rules as the Claim Brand button in Salesforce; Salesforce's validation rules back them up. */
export async function claim(user: User, accountId: string): Promise<ClaimResult> {
  if (user.role !== "rep" || !user.rep) return { ok: false, message: "Only reps can claim brands." };
  const found = await brand(accountId);
  if (!found) return { ok: false, message: "Brand not found." };
  const b = found.brand;
  if (b.Prospect_Conflict__c) return { ok: false, message: `${b.Prospect_Conflict__c} Talk to the partnerships lead first.` };
  const owner = holder(b);
  if (owner === user.rep) return { ok: false, message: `${b.Name} is already yours.` };
  if (owner) {
    const since = new Date(b.Claimed_On__c!).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    // Record the stopped approach, so the team view can count duplicates avoided.
    await composite([{ method: "POST", url: "/sobjects/Task", referenceId: "t", body: {
      Subject: `${STOPPED}: ${user.rep} tried to claim ${b.Name}`.slice(0, 255), WhatId: b.Id, Status: "Completed",
      Priority: "Normal", ActivityDate: new Date().toISOString().slice(0, 10),
      Description: `${user.rep} tried to claim ${b.Name} in the outreach portal; ${owner} has been working it since ${since}.`,
    } }]);
    return { ok: false, message: `Already taken. ${owner} has been working ${b.Name} since ${since}. Ask ${owner} before approaching anyone there.` };
  }
  const [rt] = await query<{ Id: string }>("SELECT Id FROM RecordType WHERE SobjectType = 'Opportunity' AND DeveloperName = 'Sponsorship'");
  const today = new Date(), close = new Date(Date.now() + 90 * 86400000);
  await composite([
    { method: "PATCH", url: `/sobjects/Account/${b.Id}`, referenceId: "acc", body: {
      Sales_Rep__c: user.rep, Claimed_On__c: today.toISOString().slice(0, 10), Research_Status__c: "Approved", Reviewed_By__c: user.rep } },
    { method: "PATCH", url: `/sobjects/Opportunity/Prospector_Key__c/${encodeURIComponent(`${b.Website_Domain__c}--${PROPERTY_KEY}`)}`,
      referenceId: "deal", body: {
        Name: `${b.Name} - ${PROPERTY}`.slice(0, 120), AccountId: b.Id, StageName: "Research", Property__c: PROPERTY,
        CloseDate: close.toISOString().slice(0, 10), Draft_Status__c: "Requested", ...(rt ? { RecordTypeId: rt.Id } : {}) } },
  ]);
  return { ok: true, message: `${b.Name} is yours. Drafts to its decision-makers will appear in your mailbox within 5 minutes.` };
}
