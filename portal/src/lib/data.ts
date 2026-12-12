import "server-only";
import { composite, isId, query, sf, soqlString as q } from "./salesforce";
import { CLAIM_DAYS, conflictFor, emailDomain, formatSignals, holder, isDecisionMaker, normDomain, parseSignals, score, type Signal } from "./rules";
import { loadSettings, type Settings } from "./settings";
import type { User } from "./session";

// Every read and write goes to Salesforce, the single record. The portal keeps nothing of its own.

export const STAGES = ["Research", "Outreach", "Discovery Meeting", "Valuation", "Proposal", "Negotiation", "Contracted", "Lost"];
export const OPEN_STAGES = STAGES.slice(0, 6);
const STOPPED = "Duplicate approach stopped";
const NOTE = "Note: ";
const today = () => new Date().toISOString().slice(0, 10);

export type Brand = {
  Id: string; Name: string; Website: string | null; Website_Domain__c: string | null; Industry: string | null;
  Description: string | null; BillingCity: string | null; BillingCountry: string | null; NumberOfEmployees: number | null;
  Prospect_Score__c: number | null; Prospect_Signals__c: string | null; Prospect_Conflict__c: string | null;
  Research_Status__c: string | null; Reviewed_By__c: string | null; Last_Researched__c: string | null;
  Sales_Rep__c: string | null; Claimed_On__c: string | null; Last_Outreach__c: string | null; CreatedDate: string;
  Contacts?: { totalSize: number; records: Contact[] } | null;
};
export type Contact = {
  Id: string; FirstName: string | null; LastName: string; Name: string; Title: string | null; Email: string | null;
  Phone: string | null; MobilePhone: string | null; Description: string | null; AccountId: string | null;
  Account?: { Id: string; Name: string; Sales_Rep__c: string | null } | null; CreatedDate?: string;
};
export type Deal = {
  Id: string; Name: string; StageName: string; Amount: number | null; CloseDate: string; NextStep: string | null;
  Description: string | null; Partnership_Tier__c: string | null; Draft_Status__c: string | null; Probability: number | null;
  AccountId: string; Account?: { Id: string; Name: string; Sales_Rep__c: string | null } | null; LastModifiedDate: string;
  OpportunityContactRoles?: { records: { Id: string; ContactId: string; Role: string | null; Contact: { Name: string; Title: string | null } }[] } | null;
};
export type Task = {
  Id: string; Subject: string; Status: string; Priority: string; CreatedDate: string; ActivityDate: string | null;
  Description: string | null; Outreach_Status__c: string | null; Reply_Outcome__c: string | null; Lead_Angle__c: string | null;
  Gmail_Thread_Id__c: string | null; WhoId: string | null; WhatId: string | null; LastModifiedDate: string;
  Who: { Name: string } | null; What: { Name: string; Type?: string } | null;
  Account: { Id: string; Name: string; Sales_Rep__c: string | null } | null;
};

const BRAND = "Id, Name, Website, Website_Domain__c, Industry, Description, BillingCity, BillingCountry, NumberOfEmployees, " +
  "Prospect_Score__c, Prospect_Signals__c, Prospect_Conflict__c, Research_Status__c, Reviewed_By__c, Last_Researched__c, " +
  "Sales_Rep__c, Claimed_On__c, Last_Outreach__c, CreatedDate";
const CONTACT = "Id, FirstName, LastName, Name, Title, Email, Phone, MobilePhone, Description, AccountId, Account.Id, Account.Name, Account.Sales_Rep__c, CreatedDate";
const DEAL = "Id, Name, StageName, Amount, CloseDate, NextStep, Description, Partnership_Tier__c, Draft_Status__c, Probability, " +
  "AccountId, Account.Id, Account.Name, Account.Sales_Rep__c, LastModifiedDate";
const TASK = "Id, Subject, Status, Priority, CreatedDate, ActivityDate, Description, Outreach_Status__c, Reply_Outcome__c, " +
  "Lead_Angle__c, Gmail_Thread_Id__c, WhoId, WhatId, LastModifiedDate, Who.Name, What.Name, What.Type, Account.Id, Account.Name, Account.Sales_Rep__c";

/* ------------------------------------------------------------------ brands */

export type BrandFilter = { q?: string; owner?: string; status?: string; min?: string; signal?: string; sort?: string; page?: number };
export const PAGE = 25;

export async function listBrands(f: BrandFilter, user: User) {
  const where = ["Prospect_Score__c != null"];
  if (f.q) where.push(`(Name LIKE ${q(`%${f.q}%`)} OR Website_Domain__c LIKE ${q(`%${f.q}%`)} OR Industry LIKE ${q(`%${f.q}%`)})`);
  if (f.min && !isNaN(+f.min)) where.push(`Prospect_Score__c >= ${+f.min}`);
  if (f.signal) where.push(`Prospect_Signals__c LIKE ${q(`%[${f.signal}]%`)}`);
  if (f.status === "not_a_fit") where.push("Research_Status__c = 'Not a Fit'");
  else if (f.status !== "all") where.push("(Research_Status__c = null OR Research_Status__c != 'Not a Fit')");
  const order = f.sort === "name" ? "Name" : f.sort === "recent" ? "CreatedDate DESC" : f.sort === "outreach" ? "Last_Outreach__c DESC NULLS LAST" : "Prospect_Score__c DESC, Name";
  // Ownership depends on the 60-day rule, so it is filtered after reading.
  let rows = await query<Brand>(`SELECT ${BRAND}, (SELECT Id FROM Contacts) FROM Account WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 2000`);
  const owner = f.owner === "mine" ? user.rep ?? "__none" : f.owner;
  if (owner === "free") rows = rows.filter((b) => !holder(b) && !b.Prospect_Conflict__c);
  else if (owner === "claimed") rows = rows.filter((b) => holder(b));
  else if (owner === "conflict") rows = rows.filter((b) => b.Prospect_Conflict__c);
  else if (owner && owner !== "all") rows = rows.filter((b) => holder(b) === owner);
  const page = Math.max(1, f.page || 1);
  return { total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / PAGE)), rows: rows.slice((page - 1) * PAGE, page * PAGE) };
}

export async function getBrand(id: string) {
  if (!isId(id)) return null;
  const [b] = await query<Brand>(`SELECT ${BRAND} FROM Account WHERE Id = ${q(id)}`);
  if (!b) return null;
  const [contacts, deals, tasks, history] = await Promise.all([
    query<Contact>(`SELECT ${CONTACT} FROM Contact WHERE AccountId = ${q(id)} ORDER BY LastName`),
    query<Deal>(`SELECT ${DEAL}, (SELECT Id, ContactId, Role, Contact.Name, Contact.Title FROM OpportunityContactRoles) FROM Opportunity WHERE AccountId = ${q(id)} ORDER BY CreatedDate DESC`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE AccountId = ${q(id)} ORDER BY CreatedDate DESC LIMIT 200`),
    query<{ Field: string; OldValue: string | null; NewValue: string | null; CreatedDate: string }>(
      `SELECT Field, OldValue, NewValue, CreatedDate FROM AccountHistory WHERE AccountId = ${q(id)} AND Field = 'Sales_Rep__c' ORDER BY CreatedDate DESC LIMIT 20`).catch(() => []),
  ]);
  return { brand: b, contacts, deals, tasks, history };
}

export type BrandInput = { name: string; website: string; industry: string; city: string; country: string; employees: string; description: string; signals: Signal[]; status?: string };

function brandFields(i: BrandInput, s: Settings) {
  const domain = normDomain(i.website);
  return {
    Name: i.name.trim().slice(0, 255), Website: domain ? `https://${domain}` : null, Website_Domain__c: domain || null,
    Industry: i.industry.trim().slice(0, 40) || null, BillingCity: i.city.trim() || null, BillingCountry: i.country.trim() || null,
    NumberOfEmployees: i.employees.trim() ? Math.round(+i.employees) || null : null, Description: i.description.trim() || null,
    Prospect_Signals__c: formatSignals(i.signals) || null, Prospect_Score__c: score(i.signals, s),
    Prospect_Conflict__c: conflictFor(i.industry, s),
  };
}

export async function createBrand(i: BrandInput, user: User) {
  const s = await loadSettings();
  const fields = brandFields(i, s);
  if (!fields.Name) throw new Error("Give the brand a name.");
  if (fields.Website_Domain__c) {
    const [dup] = await query<{ Id: string; Name: string }>(`SELECT Id, Name FROM Account WHERE Website_Domain__c = ${q(fields.Website_Domain__c)} LIMIT 1`);
    if (dup) throw new Error(`${dup.Name} is already on the list (${fields.Website_Domain__c}).`);
  }
  const r: { id: string } = await sf("POST", "/sobjects/Account", {
    ...fields, Research_Status__c: "Researched", Last_Researched__c: today(),
    Description: fields.Description ?? `Added by ${user.name} in the outreach portal.`,
  });
  return r.id;
}

export async function updateBrand(id: string, i: BrandInput) {
  const s = await loadSettings();
  const fields = brandFields(i, s);
  if (!fields.Name) throw new Error("The brand needs a name.");
  await sf("PATCH", `/sobjects/Account/${id}`, { ...fields, ...(i.status ? { Research_Status__c: i.status } : {}) });
}

export async function setBrandStatus(id: string, status: string, user: User) {
  await sf("PATCH", `/sobjects/Account/${id}`, { Research_Status__c: status, ...(status === "Approved" ? { Reviewed_By__c: user.name } : {}) });
}

export async function deleteBrand(id: string) {
  await sf("DELETE", `/sobjects/Account/${id}`);
}

export type Result = { ok: boolean; message: string };

/** Same rules as the Claim Brand button in Salesforce; Salesforce's validation rules back them up. */
export async function claimBrand(user: User, id: string): Promise<Result> {
  if (!user.rep) return { ok: false, message: "Only reps can claim brands. Use Reassign to give a brand to a rep." };
  const [b] = await query<Brand>(`SELECT ${BRAND} FROM Account WHERE Id = ${q(id)}`);
  if (!b) return { ok: false, message: "Brand not found." };
  if (b.Prospect_Conflict__c) return { ok: false, message: `${b.Prospect_Conflict__c}. Talk to the partnerships lead first.` };
  const owner = holder(b);
  if (owner === user.rep) return { ok: false, message: `${b.Name} is already yours.` };
  if (owner) {
    const since = fmt(b.Claimed_On__c);
    await sf("POST", "/sobjects/Task", {
      Subject: `${STOPPED}: ${user.rep} tried to claim ${b.Name}`.slice(0, 255), WhatId: b.Id, Status: "Completed", Priority: "Normal",
      ActivityDate: today(), Description: `${user.rep} tried to claim ${b.Name} in the outreach portal; ${owner} has been working it since ${since}.`,
    });
    return { ok: false, message: `Already taken. ${owner} has been working ${b.Name} since ${since}. Ask ${owner} before approaching anyone there.` };
  }
  if (b.Sales_Rep__c) await sf("PATCH", `/sobjects/Account/${b.Id}`, { Sales_Rep__c: null }); // lapsed claim: release first
  await assignAndOpenDeal(b, user.rep, user.name);
  return { ok: true, message: `${b.Name} is yours. Drafts to its decision-makers will be in your mailbox within a few minutes.` };
}

async function assignAndOpenDeal(b: Brand, rep: string, by: string) {
  const s = await loadSettings();
  const [rt] = await query<{ Id: string }>("SELECT Id FROM RecordType WHERE SobjectType = 'Opportunity' AND DeveloperName = 'Sponsorship'");
  const key = `${b.Website_Domain__c || b.Id}--${s.property.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const [existing] = await query<{ Id: string; StageName: string }>(`SELECT Id, StageName FROM Opportunity WHERE Prospector_Key__c = ${q(key)} LIMIT 1`);
  await composite([
    { method: "PATCH", url: `/sobjects/Account/${b.Id}`, referenceId: "acc", body: {
      Sales_Rep__c: rep, Claimed_On__c: today(), Research_Status__c: "Approved", Reviewed_By__c: by } },
    existing
      ? { method: "PATCH", url: `/sobjects/Opportunity/${existing.Id}`, referenceId: "deal", body: { Draft_Status__c: "Requested" } }
      : { method: "POST", url: "/sobjects/Opportunity", referenceId: "deal", body: {
          Name: `${b.Name} - ${s.property.name}`.slice(0, 120), AccountId: b.Id, StageName: "Research", Property__c: s.property.name,
          Prospector_Key__c: key, CloseDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
          Draft_Status__c: "Requested", ...(rt ? { RecordTypeId: rt.Id } : {}) } },
  ]);
}

export async function releaseBrand(user: User, id: string): Promise<Result> {
  const [b] = await query<Brand>(`SELECT ${BRAND} FROM Account WHERE Id = ${q(id)}`);
  if (!b) return { ok: false, message: "Brand not found." };
  if (user.role !== "manager" && b.Sales_Rep__c !== user.rep) return { ok: false, message: "Only the owner or a manager can release a brand." };
  await sf("PATCH", `/sobjects/Account/${id}`, { Sales_Rep__c: null, Claimed_On__c: null });
  await addNote(user, { whatId: id, text: `${user.name} released ${b.Name}${b.Sales_Rep__c ? ` (was ${b.Sales_Rep__c})` : ""}.` });
  return { ok: true, message: `${b.Name} is free to claim again.` };
}

export async function reassignBrand(user: User, id: string, rep: string): Promise<Result> {
  if (user.role !== "manager") return { ok: false, message: "Only a manager can reassign brands." };
  const [b] = await query<Brand>(`SELECT ${BRAND} FROM Account WHERE Id = ${q(id)}`);
  if (!b) return { ok: false, message: "Brand not found." };
  if (b.Prospect_Conflict__c) return { ok: false, message: `${b.Prospect_Conflict__c}. Clear the conflict first.` };
  // The 60-day rule blocks rep-to-rep changes; a manager hands over in two steps (release, then assign), both recorded.
  if (b.Sales_Rep__c) await sf("PATCH", `/sobjects/Account/${id}`, { Sales_Rep__c: null });
  await assignAndOpenDeal(b, rep, user.name);
  await addNote(user, { whatId: id, text: `${user.name} reassigned ${b.Name} ${b.Sales_Rep__c ? `from ${b.Sales_Rep__c} ` : ""}to ${rep}.` });
  return { ok: true, message: `${b.Name} now belongs to ${rep}. Drafts go to ${rep}'s mailbox.` };
}

export async function requestDrafts(id: string): Promise<Result> {
  const [deal] = await query<{ Id: string }>(`SELECT Id FROM Opportunity WHERE AccountId = ${q(id)} AND Property__c != null ORDER BY CreatedDate DESC LIMIT 1`);
  if (!deal) return { ok: false, message: "Claim the brand first: drafting starts from its deal." };
  await sf("PATCH", `/sobjects/Opportunity/${deal.Id}`, { Draft_Status__c: "Requested" });
  return { ok: true, message: "Drafting requested." };
}

/** Re-score every brand with the current signal weights (after the settings change). */
export async function rescoreAll(): Promise<number> {
  const s = await loadSettings();
  const all = await query<{ Id: string; Prospect_Signals__c: string | null; Industry: string | null; Prospect_Score__c: number }>(
    "SELECT Id, Prospect_Signals__c, Industry, Prospect_Score__c FROM Account WHERE Prospect_Score__c != null LIMIT 2000");
  const changed = all.map((a) => ({ a, sc: score(parseSignals(a.Prospect_Signals__c), s), cf: conflictFor(a.Industry, s) }))
    .filter(({ a, sc }) => sc !== a.Prospect_Score__c);
  for (let i = 0; i < changed.length; i += 200) {
    await sf("PATCH", "/composite/sobjects", { allOrNone: false, records: changed.slice(i, i + 200).map(({ a, sc, cf }) => ({
      attributes: { type: "Account" }, Id: a.Id, Prospect_Score__c: sc, Prospect_Conflict__c: cf })) });
  }
  return changed.length;
}

/* ---------------------------------------------------------------- contacts */

export type ContactFilter = { q?: string; brand?: string; dm?: string; page?: number };

export async function listContacts(f: ContactFilter, user: User) {
  const s = await loadSettings();
  const where = ["AccountId != null", "Account.Prospect_Score__c != null"];
  if (f.q) where.push(`(Name LIKE ${q(`%${f.q}%`)} OR Email LIKE ${q(`%${f.q}%`)} OR Title LIKE ${q(`%${f.q}%`)} OR Account.Name LIKE ${q(`%${f.q}%`)})`);
  if (f.brand && isId(f.brand)) where.push(`AccountId = ${q(f.brand)}`);
  if (f.dm === "mine" && user.rep) where.push(`Account.Sales_Rep__c = ${q(user.rep)}`);
  let rows = await query<Contact>(`SELECT ${CONTACT} FROM Contact WHERE ${where.join(" AND ")} ORDER BY Account.Name, LastName LIMIT 2000`);
  if (f.dm === "yes") rows = rows.filter((c) => isDecisionMaker(c.Title, s.decision_maker_titles));
  if (f.dm === "no") rows = rows.filter((c) => !isDecisionMaker(c.Title, s.decision_maker_titles));
  const ids = rows.map((c) => c.Id);
  const last = new Map<string, Task>();
  for (let i = 0; i < ids.length; i += 300) {
    const ts = await query<Task>(`SELECT ${TASK} FROM Task WHERE WhoId IN (${ids.slice(i, i + 300).map(q).join(",")}) AND Outreach_Status__c != null ORDER BY CreatedDate DESC`);
    for (const t of ts) if (t.WhoId && !last.has(t.WhoId)) last.set(t.WhoId, t);
  }
  const page = Math.max(1, f.page || 1);
  return { total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / PAGE)), rows: rows.slice((page - 1) * PAGE, page * PAGE),
    last: Object.fromEntries(last), titles: s.decision_maker_titles };
}

export async function getContact(id: string) {
  if (!isId(id)) return null;
  const [c] = await query<Contact>(`SELECT ${CONTACT} FROM Contact WHERE Id = ${q(id)}`);
  if (!c) return null;
  const tasks = await query<Task>(`SELECT ${TASK} FROM Task WHERE WhoId = ${q(id)} ORDER BY CreatedDate DESC LIMIT 100`);
  return { contact: c, tasks };
}

export type ContactInput = { first: string; last: string; title: string; email: string; phone: string; mobile: string; accountId: string; description: string };

function contactFields(i: ContactInput) {
  const email = i.email.trim().toLowerCase();
  if (!i.last.trim()) throw new Error("A contact needs a last name.");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("That email address doesn't look right.");
  return { FirstName: i.first.trim() || null, LastName: i.last.trim(), Title: i.title.trim() || null, Email: email || null,
    Email_Key__c: email || null, Phone: i.phone.trim() || null, MobilePhone: i.mobile.trim() || null,
    Description: i.description.trim() || null, ...(i.accountId && isId(i.accountId) ? { AccountId: i.accountId } : {}) };
}

async function emailTaken(email: string | null, except?: string) {
  if (!email) return null;
  const [d] = await query<Contact>(`SELECT ${CONTACT} FROM Contact WHERE Email_Key__c = ${q(email)} LIMIT 1`);
  return d && d.Id !== except ? d : null;
}

export async function createContact(i: ContactInput) {
  const f = contactFields(i);
  if (!f.AccountId) throw new Error("Pick the brand this person works for.");
  const dup = await emailTaken(f.Email_Key__c);
  if (dup) throw new Error(`${dup.Name} already has that email address${dup.Account ? ` (${dup.Account.Name})` : ""}.`);
  const r: { id: string } = await sf("POST", "/sobjects/Contact", f);
  return r.id;
}

export async function updateContact(id: string, i: ContactInput) {
  const f = contactFields(i);
  const dup = await emailTaken(f.Email_Key__c, id);
  if (dup) throw new Error(`${dup.Name} already has that email address.`);
  await sf("PATCH", `/sobjects/Contact/${id}`, f);
}

export async function deleteContact(id: string) {
  await sf("DELETE", `/sobjects/Contact/${id}`);
}

/* ------------------------------------------------------------------ import */

export type ImportRow = { line: number; first: string; last: string; title: string; email: string; phone: string; domain: string;
  brandId?: string; brandName?: string; status: "import" | "update" | "skip"; reason: string };

const COLS: Record<string, string[]> = {
  name: ["name", "full name", "contact", "contact name"], first: ["first name", "firstname", "first"], last: ["last name", "lastname", "surname", "last"],
  title: ["title", "job title", "position", "role"], email: ["email", "email address", "work email", "e-mail"],
  phone: ["phone", "phone number", "direct phone", "mobile"], domain: ["brand_domain", "domain", "company domain", "website", "company website", "brand"],
};

export async function previewImport(header: string[], rows: string[][]): Promise<ImportRow[]> {
  const s = await loadSettings();
  const idx = (k: string) => header.findIndex((h) => COLS[k].includes(h));
  const col = Object.fromEntries(Object.keys(COLS).map((k) => [k, idx(k)]));
  if (col.email < 0) throw new Error("The file needs an email column.");
  const parsed = rows.map((r, i) => {
    const get = (k: string) => (col[k] >= 0 ? (r[col[k]] || "").trim() : "");
    let first = get("first"), last = get("last");
    if (!last && get("name")) { const parts = get("name").split(/\s+/); last = parts.pop() || ""; first = parts.join(" "); }
    const email = get("email").toLowerCase();
    return { line: i + 2, first, last, title: get("title"), email, phone: get("phone"), domain: normDomain(get("domain")) || (email ? emailDomain(email) : "") };
  });
  const domains = [...new Set(parsed.map((p) => p.domain).filter(Boolean))];
  const emails = [...new Set(parsed.map((p) => p.email).filter(Boolean))];
  const brands = domains.length ? await query<{ Id: string; Name: string; Website_Domain__c: string }>(
    `SELECT Id, Name, Website_Domain__c FROM Account WHERE Website_Domain__c IN (${domains.map(q).join(",")})`) : [];
  const known = emails.length ? await query<{ Email_Key__c: string }>(`SELECT Email_Key__c FROM Contact WHERE Email_Key__c IN (${emails.map(q).join(",")})`) : [];
  const byDomain = new Map(brands.map((b) => [b.Website_Domain__c, b]));
  const existing = new Set(known.map((k) => k.Email_Key__c)), seen = new Set<string>();
  return parsed.map((p) => {
    const b = byDomain.get(p.domain);
    const row: ImportRow = { ...p, brandId: b?.Id, brandName: b?.Name, status: "import", reason: "New decision-maker" };
    if (!p.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email)) return { ...row, status: "skip", reason: "No valid email" };
    if (!p.last) return { ...row, status: "skip", reason: "No name" };
    if (!isDecisionMaker(p.title, s.decision_maker_titles)) return { ...row, status: "skip", reason: `Not a decision-maker (${p.title || "no title"})` };
    if (!b) return { ...row, status: "skip", reason: `Brand not on the list (${p.domain || "no domain"}): add it first` };
    if (seen.has(p.email)) return { ...row, status: "skip", reason: "Duplicate row in this file" };
    seen.add(p.email);
    if (existing.has(p.email)) return { ...row, status: "update", reason: "Already in Salesforce: details will be updated" };
    return row;
  });
}

export async function runImport(rows: ImportRow[], user: User) {
  const todo = rows.filter((r) => r.status !== "skip" && r.brandId);
  let saved = 0; const errors: string[] = [];
  for (let i = 0; i < todo.length; i += 200) {
    const res: { success: boolean; errors: { message: string }[] }[] = await sf("PATCH", "/composite/sobjects/Contact/Email_Key__c", {
      allOrNone: false, records: todo.slice(i, i + 200).map((r) => ({ attributes: { type: "Contact" }, Email_Key__c: r.email, Email: r.email,
        FirstName: r.first || null, LastName: r.last, Title: r.title || null, Phone: r.phone || null, AccountId: r.brandId,
        Description: `Imported by ${user.name} in the outreach portal.` })) });
    res.forEach((x, j) => (x.success ? saved++ : errors.push(`${todo[i + j].email}: ${x.errors.map((e) => e.message).join(" ")}`)));
  }
  return { saved, errors };
}

/* ------------------------------------------------------------------- deals */

export async function listDeals(user: User, scope: string) {
  const mine = scope === "mine" && user.rep ? ` AND Account.Sales_Rep__c = ${q(user.rep)}` : "";
  return query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Property__c != null${mine} ORDER BY LastModifiedDate DESC LIMIT 1000`);
}

export async function getDeal(id: string) {
  if (!isId(id)) return null;
  const [d] = await query<Deal>(`SELECT ${DEAL}, (SELECT Id, ContactId, Role, Contact.Name, Contact.Title FROM OpportunityContactRoles) FROM Opportunity WHERE Id = ${q(id)}`);
  if (!d) return null;
  const [tasks, contacts] = await Promise.all([
    query<Task>(`SELECT ${TASK} FROM Task WHERE WhatId = ${q(id)} ORDER BY CreatedDate DESC LIMIT 100`),
    query<Contact>(`SELECT ${CONTACT} FROM Contact WHERE AccountId = ${q(d.AccountId)} ORDER BY LastName`),
  ]);
  return { deal: d, tasks, contacts };
}

export type DealInput = { name: string; stage: string; amount: string; close: string; tier: string; next: string; description: string };

export async function updateDeal(id: string, i: DealInput) {
  if (!STAGES.includes(i.stage)) throw new Error("Pick a stage.");
  await sf("PATCH", `/sobjects/Opportunity/${id}`, {
    Name: i.name.trim().slice(0, 120), StageName: i.stage, Amount: i.amount.trim() ? +i.amount.replace(/[^0-9.]/g, "") : null,
    CloseDate: i.close || today(), Partnership_Tier__c: i.tier || null, NextStep: i.next.trim().slice(0, 255) || null,
    Description: i.description.trim() || null,
  });
}

export async function moveDeal(id: string, stage: string) {
  if (!STAGES.includes(stage)) throw new Error("Unknown stage.");
  await sf("PATCH", `/sobjects/Opportunity/${id}`, { StageName: stage });
}

export async function addContactRole(dealId: string, contactId: string, role: string) {
  await sf("POST", "/sobjects/OpportunityContactRole", { OpportunityId: dealId, ContactId: contactId, Role: role || "Decision Maker" });
}

export async function removeContactRole(roleId: string) {
  await sf("DELETE", `/sobjects/OpportunityContactRole/${roleId}`);
}

/* ------------------------------------------------------------ tasks, notes */

export async function myTasks(user: User, show: string) {
  const done = show === "done" ? "Status = 'Completed'" : "Status != 'Completed'";
  const rows = await query<Task>(`SELECT ${TASK} FROM Task WHERE ${done} AND (NOT Subject LIKE '${STOPPED}%') ` +
    `AND (NOT Subject LIKE '${NOTE}%') ORDER BY ActivityDate ASC NULLS LAST, CreatedDate DESC LIMIT 1000`);
  // A rep's tasks: those on their brands, plus ones they added themselves (Description can't be filtered in SOQL).
  return user.role === "manager" ? rows.slice(0, 300)
    : rows.filter((t) => t.Account?.Sales_Rep__c === user.rep || (t.Description ?? "").includes(`for ${user.name} in the outreach portal`)).slice(0, 300);
}

export type TaskInput = { subject: string; due: string; priority: string; whatId: string; whoId: string; description: string };

export async function createTask(user: User, i: TaskInput) {
  if (!i.subject.trim()) throw new Error("Give the task a title.");
  await sf("POST", "/sobjects/Task", {
    Subject: i.subject.trim().slice(0, 255), ActivityDate: i.due || null, Priority: i.priority || "Normal", Status: "Not Started",
    WhatId: isId(i.whatId) ? i.whatId : null, WhoId: isId(i.whoId) ? i.whoId : null,
    Description: `${i.description.trim()}${i.description.trim() ? "\n\n" : ""}Added for ${user.name} in the outreach portal.`,
  });
}

export async function updateTask(id: string, fields: Record<string, unknown>) {
  await sf("PATCH", `/sobjects/Task/${id}`, fields);
}

export async function deleteTask(id: string) {
  await sf("DELETE", `/sobjects/Task/${id}`);
}

export async function addNote(user: User, i: { whatId?: string; whoId?: string; text: string }) {
  if (!i.text.trim()) throw new Error("The note is empty.");
  await sf("POST", "/sobjects/Task", {
    Subject: `${NOTE}${i.text.trim().split("\n")[0]}`.slice(0, 255), Description: `${i.text.trim()}\n\n— ${user.name}`,
    Status: "Completed", Priority: "Normal", ActivityDate: today(),
    WhatId: i.whatId && isId(i.whatId) ? i.whatId : null, WhoId: i.whoId && isId(i.whoId) ? i.whoId : null,
  });
}

/* ------------------------------------------------------------------- inbox */

export async function inbox(user: User) {
  const mine = user.rep ? ` AND Account.Sales_Rep__c = ${q(user.rep)}` : "";
  const [emails, followups, fixes] = await Promise.all([
    query<Task>(`SELECT ${TASK} FROM Task WHERE Outreach_Status__c != null${mine} ORDER BY CreatedDate DESC LIMIT 500`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Subject LIKE 'Reply from %'${mine} ORDER BY CreatedDate DESC LIMIT 200`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE (Subject LIKE 'AI draft%') AND Status != 'Completed'${mine} ORDER BY CreatedDate DESC LIMIT 100`),
  ]);
  return { emails, followups, fixes };
}

export async function redraft(taskId: string): Promise<Result> {
  const [t] = await query<Task>(`SELECT ${TASK} FROM Task WHERE Id = ${q(taskId)}`);
  if (!t?.WhatId) return { ok: false, message: "Task not found." };
  await sf("PATCH", `/sobjects/Opportunity/${t.WhatId}`, { Draft_Status__c: "Requested" });
  await sf("PATCH", `/sobjects/Task/${taskId}`, { Status: "Completed" });
  return { ok: true, message: "A new draft has been requested." };
}

/* ------------------------------------------------------------- dashboards */

export async function dashboard(user: User) {
  const mine = user.rep ? ` AND Account.Sales_Rep__c = ${q(user.rep)}` : "";
  const [tasks, free, deals, replies, brandsAll] = await Promise.all([
    myTasks(user, "open"),
    query<Brand>(`SELECT ${BRAND} FROM Account WHERE Prospect_Score__c != null AND Prospect_Conflict__c = null AND (Research_Status__c = null OR Research_Status__c != 'Not a Fit') ORDER BY Prospect_Score__c DESC LIMIT 200`),
    query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Property__c != null${mine} LIMIT 1000`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Outreach_Status__c = 'Replied'${mine} ORDER BY LastModifiedDate DESC LIMIT 5`),
    query<Brand>(`SELECT ${BRAND} FROM Account WHERE Prospect_Score__c != null LIMIT 2000`),
  ]);
  return {
    tasks, replies, deals,
    free: free.filter((b) => !holder(b)).slice(0, 6),
    myBrands: user.rep ? brandsAll.filter((b) => holder(b) === user.rep) : brandsAll.filter((b) => holder(b)),
    newThisWeek: brandsAll.filter((b) => Date.now() - Date.parse(b.CreatedDate) < 7 * 86400000).length,
    totalBrands: brandsAll.length,
  };
}

export async function team() {
  const [brands, tasks, stopped, deals] = await Promise.all([
    query<Brand>(`SELECT ${BRAND} FROM Account WHERE Prospect_Score__c != null LIMIT 2000`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Outreach_Status__c != null ORDER BY CreatedDate DESC LIMIT 2000`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Subject LIKE '${STOPPED}%' ORDER BY CreatedDate DESC LIMIT 200`),
    query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Property__c != null LIMIT 2000`),
  ]);
  return { brands, tasks, stopped, deals };
}

export async function automationActivity() {
  const latest = async (soql: string) => (await query<{ CreatedDate?: string; LastModifiedDate?: string; Name?: string; Subject?: string }>(soql))[0] ?? null;
  const [brand, contact, draft, reply, settings] = await Promise.all([
    latest("SELECT Name, CreatedDate FROM Account WHERE Prospect_Score__c != null ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Name, CreatedDate FROM Contact WHERE Email_Key__c != null ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Subject, CreatedDate FROM Task WHERE Outreach_Status__c != null ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Subject, LastModifiedDate FROM Task WHERE Outreach_Status__c IN ('Sent','Replied') ORDER BY LastModifiedDate DESC LIMIT 1"),
    loadSettings(),
  ]);
  return { brand, contact, draft, reply, settings };
}

export { CLAIM_DAYS };
export const fmt = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "–");
