import "server-only";
import { cache } from "react";
import { query } from "./salesforce";
import { loadSettings } from "./settings";

/** Service levels the team commits to. Managers edit the numbers on the Targets page. */
export type SlaConfig = { reply_hours: number; draft_days: number };
export const SLA_DEFAULTS: SlaConfig = { reply_hours: 24, draft_days: 2 };

export type SlaItem = { id: string; subject: string; dealId: string | null; since: string; hours: number; state: "met" | "late" | "waiting" | "overdue" };
export type SlaLine = { met: number; late: number; waiting: number; items: SlaItem[] };
export type SlaRep = { replies: SlaLine; drafts: SlaLine; overdue: SlaItem[] };

const H = 3600_000;
const blank = (): SlaRep => ({ replies: { met: 0, late: 0, waiting: 0, items: [] }, drafts: { met: 0, late: 0, waiting: 0, items: [] }, overdue: [] });
/** Share of finished items that met the level (null when there is nothing to judge yet). */
export const slaRate = (l: SlaLine) => (l.met + l.late ? l.met / (l.met + l.late) : null);

/** The last 90 days, per rep (the owner of the deal each task belongs to):
 *  - reply follow-up: the follow-up task created when a contact replies is completed within reply_hours;
 *  - drafts: a draft in the rep's mailbox is sent within draft_days (from when it was written to when the send was detected);
 *  - overdue: open tasks past their due date. */
export const slaReport = cache(async (): Promise<{ cfg: SlaConfig; byRep: Map<string, SlaRep> }> => {
  const s = await loadSettings();
  const cfg = { ...SLA_DEFAULTS, ...(s.sla ?? {}) };
  type T = { Id: string; Subject: string; Status: string; IsClosed: boolean; CreatedDate: string; CompletedDateTime: string | null; LastModifiedDate: string;
    ActivityDate: string | null; Outreach_Status__c: string | null; WhatId: string | null };
  const F = "Id, Subject, Status, IsClosed, CreatedDate, CompletedDateTime, LastModifiedDate, ActivityDate, Outreach_Status__c, WhatId";
  const [deals, followUps, drafts, overdue] = await Promise.all([
    query<{ Id: string; Sales_Rep__c: string | null }>("SELECT Id, Sales_Rep__c FROM Opportunity WHERE Sales_Rep__c != null LIMIT 5000"),
    query<T>(`SELECT ${F} FROM Task WHERE Subject LIKE 'Reply from %' AND CreatedDate = LAST_N_DAYS:90 LIMIT 2000`),
    query<T>(`SELECT ${F} FROM Task WHERE Gmail_Thread_Id__c != null AND Outreach_Status__c IN ('Drafted','Sent','Replied') AND CreatedDate = LAST_N_DAYS:90 LIMIT 2000`),
    query<T>(`SELECT ${F} FROM Task WHERE IsClosed = false AND ActivityDate < TODAY LIMIT 2000`),
  ]);
  const repOf = new Map(deals.map((d) => [d.Id, d.Sales_Rep__c!]));
  const byRep = new Map<string, SlaRep>();
  const of = (t: T) => { const r = t.WhatId && repOf.get(t.WhatId); if (!r) return null; if (!byRep.has(r)) byRep.set(r, blank()); return byRep.get(r)!; };
  const now = Date.now();
  const add = (line: SlaLine, t: T, end: number | null, limitH: number) => {
    const hours = ((end ?? now) - Date.parse(t.CreatedDate)) / H;
    const state = end == null ? (hours > limitH ? "late" : "waiting") : hours <= limitH ? "met" : "late";
    line[state === "met" ? "met" : state === "late" ? "late" : "waiting"]++;
    line.items.push({ id: t.Id, subject: t.Subject, dealId: t.WhatId, since: t.CreatedDate, hours: Math.round(hours), state });
  };
  for (const t of followUps) { const r = of(t); if (r) add(r.replies, t, t.IsClosed ? Date.parse(t.CompletedDateTime ?? t.LastModifiedDate) : null, cfg.reply_hours); }
  for (const t of drafts) { const r = of(t); if (r) add(r.drafts, t, t.Outreach_Status__c === "Drafted" ? null : Date.parse(t.LastModifiedDate), cfg.draft_days * 24); }
  for (const t of overdue) {
    const r = of(t);
    if (r) r.overdue.push({ id: t.Id, subject: t.Subject, dealId: t.WhatId, since: t.ActivityDate ?? t.CreatedDate, hours: Math.round((now - Date.parse(`${t.ActivityDate}T23:59:59Z`)) / H), state: "overdue" });
  }
  for (const r of byRep.values()) for (const l of [r.replies, r.drafts]) l.items.sort((a, b) => (a.state === "late" ? -1 : 1) - (b.state === "late" ? -1 : 1) || b.since.localeCompare(a.since));
  return { cfg, byRep };
});

export const emptySla = blank;
