import "server-only";
import { cache } from "react";
import { query } from "./salesforce";
import { parseSignals } from "./rules";
import { clientLabel, type Deal, type Task } from "./data";
import type { User } from "./session";

// Metrics in the style of Steep's semantic layer: each metric is a set of dated facts with dimensions,
// aggregated into time buckets on request. Everything is computed live from Salesforce; nothing is stored.

export type Unit = "count" | "money" | "percent";
type Fact = { date: string; value: number; dims: Record<string, string> };
type Facts = { emails: Fact[]; replies: Fact[]; interested: Fact[]; drafts: Fact[]; brands: Fact[]; approached: Fact[]; pipeline: Fact[]; won: Fact[]; contacts: Fact[]; intros: Fact[]; insights: Fact[] };

export const DIMS: Record<string, string> = {
  rep: "Rep", client: "Client", angle: "Opening angle", outcome: "Reply outcome", industry: "Industry",
  country: "Country", signal: "Signal", stage: "Stage", kind: "Insight kind",
};

export type MetricDef = {
  key: string; name: string; description: string; category: string; unit: Unit; dims: string[];
  source: keyof Facts | { num: keyof Facts; den: keyof Facts };
  /** For "higher is better" colouring of the change vs the previous period. */
  goodWhenUp?: boolean;
};

export const METRICS: MetricDef[] = [
  { key: "emails_sent", name: "Emails sent", category: "Outreach", unit: "count", source: "emails", dims: ["rep", "client", "angle"], description: "First emails that left a rep's mailbox. Counted on the day the draft was created; drafts that were never sent don't count." },
  { key: "drafts_written", name: "Drafts written", category: "Outreach", unit: "count", source: "drafts", dims: ["rep", "client", "angle"], description: "Personalised first-email drafts the workflow wrote into a rep's mailbox, sent or not." },
  { key: "intros_suggested", name: "Intros instead of cold emails", category: "Outreach", unit: "count", source: "intros", dims: ["rep", "client"], description: "Times the system found a colleague already talking to a contact and suggested asking them for an intro instead of a cold email." },
  { key: "replies", name: "Replies", category: "Replies", unit: "count", source: "replies", dims: ["rep", "client", "angle", "outcome"], description: "Sent emails that got a reply, of any kind (interested, not now, out of office…)." },
  { key: "reply_rate", name: "Reply rate", category: "Replies", unit: "percent", source: { num: "replies", den: "emails" }, dims: ["rep", "client", "angle"], description: "Replies divided by emails sent in the same period. Small numbers swing a lot: treat it as a hint until there are dozens of emails." },
  { key: "interested", name: "Interested replies", category: "Replies", unit: "count", source: "interested", dims: ["rep", "client", "angle"], description: "Replies the classifier marked as interested: the brand wants to talk." },
  { key: "brands_discovered", name: "Brands discovered", category: "Prospecting", unit: "count", source: "brands", dims: ["industry", "country", "signal"], description: "Brands added to the shared prospect list, by the weekly discovery workflow or by hand. Signal is the brand's first 'why now' reason." },
  { key: "brands_approached", name: "Brands approached", category: "Prospecting", unit: "count", source: "approached", dims: ["rep", "client"], description: "Deals started: a rep began outreach to a brand for one of the agency's clients." },
  { key: "contacts_added", name: "Contacts added", category: "Prospecting", unit: "count", source: "contacts", dims: [], description: "People added at brands on the list, found by the enrichment workflow, imported or typed in." },
  { key: "pipeline_value", name: "Pipeline value", category: "Pipeline", unit: "money", source: "pipeline", dims: ["stage", "client", "rep"], description: "Total value of open sponsorship deals, by the date each deal was created. Deals without a value count as zero." },
  { key: "deals_won", name: "Deals won", category: "Pipeline", unit: "count", source: "won", dims: ["client", "rep"], description: "Deals moved to Contracted, by close date." },
  { key: "insights_captured", name: "Brand insights captured", category: "Knowledge", unit: "count", source: "insights", dims: ["kind"], description: "Things brands told us (regions, sports, timing) saved to brand memory so the next client can go back to them." },
];
export const metricByKey = (k: string) => METRICS.find((m) => m.key === k);
export const CATEGORIES = [...new Set(METRICS.map((m) => m.category))];

/* ------------------------------------------------------------------ facts */

const loadRaw = cache(async () => {
  const [brands, tasks, intros, deals, contacts, insights] = await Promise.all([
    query<{ Id: string; Industry: string | null; BillingCountry: string | null; Prospect_Signals__c: string | null; CreatedDate: string; Last_Researched__c: string | null }>(
      "SELECT Id, Industry, BillingCountry, Prospect_Signals__c, CreatedDate, Last_Researched__c FROM Account WHERE Prospect_Score__c != null LIMIT 5000"),
    query<Task>("SELECT Id, Subject, Status, CreatedDate, ActivityDate, Outreach_Status__c, Reply_Outcome__c, Lead_Angle__c, WhatId, Account.Sales_Rep__c FROM Task WHERE Outreach_Status__c != null LIMIT 5000"),
    query<Task>("SELECT Id, Subject, CreatedDate, ActivityDate, WhatId, Account.Sales_Rep__c FROM Task WHERE Subject LIKE 'Already in conversation%' LIMIT 2000"),
    query<Deal>("SELECT Id, StageName, Amount, CloseDate, CreatedDate, Started_On__c, Sales_Rep__c, Client__c, Client__r.Name, Client__r.Confidential__c, Client__r.Sales_Rep__c FROM Opportunity WHERE Client__c != null LIMIT 5000"),
    query<{ Id: string; CreatedDate: string }>("SELECT Id, CreatedDate FROM Contact WHERE AccountId != null LIMIT 10000"),
    query<{ Id: string; CreatedDate: string; Captured_On__c: string | null; Kind__c: string | null }>("SELECT Id, CreatedDate, Captured_On__c, Kind__c FROM Brand_Insight__c LIMIT 5000"),
  ]);
  return { brands, tasks, intros, deals, contacts, insights };
});

const signalName: Record<string, string> = { us_expansion: "US expansion", ipo: "Going public", funding: "Raised money", global_growth: "Global growth", marketing_push: "Marketing push" };
/** A record's business date: its own date field (task date, research date, deal start…) when that is earlier than
 *  the system creation date, which Salesforce stamps on import and can't be back-dated. */
const on = (created: string, own?: string | null) => (own && Date.parse(`${own.slice(0, 10)}T12:00:00Z`) < Date.parse(created) ? own.slice(0, 10) : created);
const pretty = (k: string) => signalName[k] ?? k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const loadFacts = cache(async (user: User): Promise<Facts> => {
  const r = await loadRaw();
  const dealOf = new Map(r.deals.map((d) => [d.Id, d]));
  const who = (t: Task) => {
    const d = t.WhatId ? dealOf.get(t.WhatId) : undefined;
    return { rep: d?.Sales_Rep__c ?? t.Account?.Sales_Rep__c ?? "Unassigned", client: d ? clientLabel(user, d) : "No client" };
  };
  const out = (t: Task) => ({ ...who(t), angle: t.Lead_Angle__c ? pretty(t.Lead_Angle__c) : "Not recorded" });
  const sent = r.tasks.filter((t) => t.Outreach_Status__c === "Sent" || t.Outreach_Status__c === "Replied");
  const replied = r.tasks.filter((t) => t.Outreach_Status__c === "Replied");
  const dealDims = (d: Deal) => ({ rep: d.Sales_Rep__c ?? "Unassigned", client: clientLabel(user, d), stage: d.StageName });
  return {
    emails: sent.map((t) => ({ date: on(t.CreatedDate, t.ActivityDate), value: 1, dims: out(t) })),
    drafts: r.tasks.map((t) => ({ date: on(t.CreatedDate, t.ActivityDate), value: 1, dims: out(t) })),
    replies: replied.map((t) => ({ date: on(t.CreatedDate, t.ActivityDate), value: 1, dims: { ...out(t), outcome: t.Reply_Outcome__c ?? "Unclassified" } })),
    interested: replied.filter((t) => t.Reply_Outcome__c === "Interested").map((t) => ({ date: on(t.CreatedDate, t.ActivityDate), value: 1, dims: out(t) })),
    intros: r.intros.map((t) => ({ date: on(t.CreatedDate, t.ActivityDate), value: 1, dims: who(t) })),
    brands: r.brands.map((b) => ({ date: on(b.CreatedDate, b.Last_Researched__c), value: 1, dims: { industry: b.Industry ?? "Unknown", country: b.BillingCountry ?? "Unknown", signal: pretty(parseSignals(b.Prospect_Signals__c)[0]?.signal ?? "none") } })),
    approached: r.deals.map((d) => ({ date: d.Started_On__c ?? d.CreatedDate ?? d.CloseDate, value: 1, dims: dealDims(d) })),
    pipeline: r.deals.filter((d) => !["Contracted", "Lost"].includes(d.StageName)).map((d) => ({ date: on(d.CreatedDate ?? d.CloseDate, d.Started_On__c), value: d.Amount ?? 0, dims: dealDims(d) })),
    won: r.deals.filter((d) => d.StageName === "Contracted").map((d) => ({ date: d.CloseDate, value: 1, dims: dealDims(d) })),
    contacts: r.contacts.map((c) => ({ date: c.CreatedDate, value: 1, dims: {} })),
    insights: r.insights.map((i) => ({ date: on(i.CreatedDate, i.Captured_On__c), value: 1, dims: { kind: i.Kind__c ?? "Other" } })),
  };
});

/* ------------------------------------------------------------- time windows */

export type Grain = "day" | "week" | "month" | "quarter";
export const PERIODS = [
  { key: "1w", label: "Week", days: 7, grain: "day" as Grain },
  { key: "1m", label: "Month", days: 30, grain: "day" as Grain },
  { key: "3m", label: "Quarter", days: 91, grain: "week" as Grain },
  { key: "6m", label: "6M", days: 182, grain: "week" as Grain },
  { key: "1y", label: "Year", days: 365, grain: "month" as Grain },
  { key: "2y", label: "2Y", days: 730, grain: "month" as Grain },
];
export const GRAINS: { key: Grain; label: string }[] = [{ key: "day", label: "Day" }, { key: "week", label: "Week" }, { key: "month", label: "Month" }, { key: "quarter", label: "Quarter" }];

const DAY = 86400000;
const startOf = (t: number, g: Grain) => {
  const d = new Date(t); d.setUTCHours(0, 0, 0, 0);
  if (g === "week") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (g === "month") d.setUTCDate(1);
  if (g === "quarter") { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (d.getUTCMonth() % 3)); }
  return d.getTime();
};
const next = (t: number, g: Grain) => {
  const d = new Date(t);
  if (g === "day") d.setUTCDate(d.getUTCDate() + 1);
  if (g === "week") d.setUTCDate(d.getUTCDate() + 7);
  if (g === "month") d.setUTCMonth(d.getUTCMonth() + 1);
  if (g === "quarter") d.setUTCMonth(d.getUTCMonth() + 3);
  return d.getTime();
};
const label = (t: number, g: Grain) => {
  const d = new Date(t);
  if (g === "month") return d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
  if (g === "quarter") return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${String(d.getUTCFullYear()).slice(2)}`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

export type Window = { period: string; grain: Grain; offset: number; start: number; end: number; title: string };
export function windowOf(period = "1m", offset = 0, grain?: string): Window {
  const p = PERIODS.find((x) => x.key === period) ?? PERIODS[1];
  const g = (GRAINS.find((x) => x.key === grain)?.key ?? p.grain) as Grain;
  const end = startOf(Date.now(), "day") + DAY - offset * p.days * DAY;
  const start = end - p.days * DAY;
  const fmt = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const title = offset === 0 ? `Last ${p.key === "1w" ? "7 days" : p.key === "1m" ? "30 days" : p.key === "3m" ? "3 months" : p.key === "6m" ? "6 months" : p.key === "1y" ? "12 months" : "2 years"}` : `${fmt(start)} – ${fmt(end - DAY)}`;
  return { period: p.key, grain: g, offset, start, end, title };
}

/** A calendar month as a window (0 = this month so far), for targets. */
export function monthWindow(back = 0): Window {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1);
  const end = back === 0 ? startOf(Date.now(), "day") + DAY : Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back + 1, 1);
  const title = new Date(start).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return { period: "month", grain: "day", offset: back, start, end, title };
}

/** Share of the current calendar month that has passed (0–1). */
export function monthElapsed() {
  const now = Date.now(), d = new Date(now);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return (now - start) / (end - start);
}

/** Months as buckets, for the home page's monthly bars. */
export function monthsWindow(n: number): Window {
  const now = new Date();
  return { period: `${n}mo`, grain: "month", offset: 0, start: Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n + 1, 1), end: startOf(Date.now(), "day") + DAY, title: `Last ${n} months` };
}

/* ------------------------------------------------------------- aggregation */

export type Query = { metric: MetricDef; win: Window; breakdown?: string; filters?: [string, string][]; cumulative?: boolean; compare?: boolean };
export type SeriesOut = { name: string; values: (number | null)[]; total: number | null };
export type Result = { labels: string[]; starts: number[]; series: SeriesOut[]; compare?: SeriesOut; total: number | null; prevTotal: number | null };

const keep = (f: Fact, filters: [string, string][]) => filters.every(([k, v]) => f.dims[k] === v);
const ratio = (n: number, d: number) => (d ? n / d : null);

export async function run(user: User, q: Query): Promise<Result> {
  const facts = await loadFacts(user);
  const filters = q.filters ?? [];
  const src = q.metric.source;
  const num = (typeof src === "string" ? facts[src] : facts[src.num]).filter((f) => keep(f, filters));
  const den = typeof src === "string" ? null : facts[src.den].filter((f) => keep(f, filters));

  const starts: number[] = [];
  for (let t = startOf(q.win.start, q.win.grain); t < q.win.end; t = next(t, q.win.grain)) starts.push(t);
  const idx = (iso: string, from: number, to: number) => {
    const t = Date.parse(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
    if (t < from || t >= to) return -1;
    let i = starts.length - 1;
    while (i > 0 && starts[i] > startOf(t, q.win.grain)) i--;
    return i;
  };
  const sumIn = (fs: Fact[], from: number, to: number) => fs.reduce((s, f) => { const t = Date.parse(f.date); return t >= from && t < to ? s + f.value : s; }, 0);

  const bucket = (fs: Fact[], from = q.win.start, to = q.win.end, shift = 0) => {
    const v = starts.map(() => 0);
    for (const f of fs) { const i = idx(new Date(Date.parse(f.date) + shift).toISOString(), from + shift, to + shift); if (i >= 0) v[i] += f.value; }
    return v;
  };
  const combine = (n: number[], d: number[] | null): (number | null)[] => {
    if (q.cumulative) { let a = 0, b = 0; return n.map((x, i) => { a += x; b += d ? d[i] : 0; return d ? ratio(a, b) : a; }); }
    return n.map((x, i) => (d ? ratio(x, d[i]) : x));
  };
  const totalOf = (n: Fact[], d: Fact[] | null, from: number, to: number) => (d ? ratio(sumIn(n, from, to), sumIn(d, from, to)) : sumIn(n, from, to));

  let series: SeriesOut[];
  const dim = q.breakdown && q.metric.dims.includes(q.breakdown) ? q.breakdown : undefined;
  if (dim) {
    const totals = new Map<string, number>();
    for (const f of num) { const t = Date.parse(f.date); if (t >= q.win.start && t < q.win.end) totals.set(f.dims[dim] ?? "None", (totals.get(f.dims[dim] ?? "None") ?? 0) + f.value); }
    if (den) for (const f of den) { const t = Date.parse(f.date); if (t >= q.win.start && t < q.win.end && !totals.has(f.dims[dim] ?? "None")) totals.set(f.dims[dim] ?? "None", 0); }
    const names = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const top = names.slice(0, 6), rest = new Set(names.slice(6));
    const pick = (fs: Fact[], n: string) => fs.filter((f) => (n === "Other" ? rest.has(f.dims[dim] ?? "None") : (f.dims[dim] ?? "None") === n));
    series = [...top, ...(rest.size ? ["Other"] : [])].map((n) => {
      const a = pick(num, n), b = den ? pick(den, n) : null;
      return { name: n, values: combine(bucket(a), b ? bucket(b) : null), total: totalOf(a, b, q.win.start, q.win.end) };
    });
  } else {
    series = [{ name: q.metric.name, values: combine(bucket(num), den ? bucket(den) : null), total: totalOf(num, den, q.win.start, q.win.end) }];
  }

  const len = q.win.end - q.win.start;
  const total = totalOf(num, den, q.win.start, q.win.end);
  const prevTotal = totalOf(num, den, q.win.start - len, q.win.start);
  const compare = q.compare ? { name: "Previous period", values: combine(bucket(num, q.win.start - len, q.win.start, len), den ? bucket(den, q.win.start - len, q.win.start, len) : null), total: prevTotal } : undefined;
  return { labels: starts.map((t) => label(t, q.win.grain)), starts, series, compare, total, prevTotal };
}

/** Distinct values of each dimension in a metric's facts, for the filter picker. */
export async function dimValues(user: User, metric: MetricDef) {
  const facts = await loadFacts(user);
  const src = metric.source;
  const fs = typeof src === "string" ? facts[src] : [...facts[src.num], ...facts[src.den]];
  return Object.fromEntries(metric.dims.map((d) => [d, [...new Set(fs.map((f) => f.dims[d]).filter(Boolean))].sort()]));
}

export const fmtValue = (v: number | null | undefined, unit: Unit) => {
  if (v == null) return "–";
  if (unit === "percent") return `${(v * 100).toFixed(v * 100 >= 10 || v === 0 ? 0 : 1)}%`;
  if (unit === "money") return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: Math.abs(v) >= 10000 ? "compact" : "standard", maximumFractionDigits: Math.abs(v) >= 10000 ? 1 : 0 }).format(v);
  return new Intl.NumberFormat("en-US", { notation: Math.abs(v) >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(v);
};
export const delta = (now: number | null, prev: number | null, unit: Unit) => {
  if (now == null || prev == null) return null;
  if (unit === "percent") return { text: `${now >= prev ? "+" : ""}${((now - prev) * 100).toFixed(1)} pts`, up: now >= prev };
  if (prev === 0) return now === 0 ? { text: "No change", up: true } : { text: "New", up: true };
  const p = ((now - prev) / prev) * 100;
  return { text: `${p >= 0 ? "+" : ""}${p.toFixed(p >= 100 || p <= -100 ? 0 : 1)}%`, up: p >= 0 };
};
