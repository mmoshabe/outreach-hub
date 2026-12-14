import "server-only";
import { composite, isId, query, sf, soqlString as q } from "./salesforce";
import { CLAIM_DAYS, conflictFor, emailDomain, formatSignals, isDecisionMaker, normDomain, parseSignals, score, type Signal } from "./rules";
import { AUTO_START_DEFAULTS, loadSettings, type Settings } from "./settings";
import { listUsers, type User } from "./session";
import { startWorkflow } from "./n8n";
import { optional } from "./config";

// Every read and write goes to Salesforce, the single record. The portal keeps nothing of its own.

export const STAGES = ["Research", "Outreach", "Discovery Meeting", "Valuation", "Proposal", "Negotiation", "Contracted", "Lost"];
export const OPEN_STAGES = STAGES.slice(0, 6);
const STOPPED = "Duplicate approach stopped";
const NOTE = "Note: ";
const today = () => new Date().toISOString().slice(0, 10);

/** Who added / last changed a record and when. Dates are Salesforce's own; names are stamped by the portal and the
 *  automations (Salesforce itself only knows the one integration user). Missing names = before tracking began. */
export type Audit = { CreatedDate?: string; LastModifiedDate?: string; Added_By__c?: string | null; Changed_By__c?: string | null };
export type Brand = Audit & {
  Id: string; Name: string; Website: string | null; Website_Domain__c: string | null; Industry: string | null;
  Description: string | null; BillingCity: string | null; BillingCountry: string | null; NumberOfEmployees: number | null;
  Prospect_Score__c: number | null; Prospect_Signals__c: string | null; Prospect_Conflict__c: string | null;
  Research_Status__c: string | null; Reviewed_By__c: string | null; Last_Researched__c: string | null;
  Sales_Rep__c: string | null; Claimed_On__c: string | null; Last_Outreach__c: string | null; CreatedDate: string;
  Contacts?: { totalSize: number; records: Contact[] } | null;
};
export type Contact = Audit & {
  Id: string; FirstName: string | null; LastName: string; Name: string; Title: string | null; Email: string | null;
  Phone: string | null; MobilePhone: string | null; Description: string | null; AccountId: string | null;
  Account?: { Id: string; Name: string; Sales_Rep__c: string | null } | null; CreatedDate?: string;
};
export type Deal = Audit & {
  Id: string; Name: string; StageName: string; Amount: number | null; CloseDate: string; NextStep: string | null;
  Description: string | null; Partnership_Tier__c: string | null; Draft_Status__c: string | null; Probability: number | null;
  AccountId: string; Account?: { Id: string; Name: string; Sales_Rep__c: string | null } | null; LastModifiedDate: string;
  Client__c: string | null; Client__r: { Name: string; Confidential__c: boolean; Sales_Rep__c: string | null } | null;
  Sales_Rep__c: string | null; Started_On__c: string | null; CreatedDate?: string;
  OpportunityContactRoles?: { records: { Id: string; ContactId: string; Role: string | null; Contact: { Name: string; Title: string | null } }[] } | null;
};
export type Task = Audit & {
  Id: string; Subject: string; Status: string; Priority: string; CreatedDate: string; ActivityDate: string | null;
  Description: string | null; Outreach_Status__c: string | null; Reply_Outcome__c: string | null; Lead_Angle__c: string | null;
  Gmail_Thread_Id__c: string | null; WhoId: string | null; WhatId: string | null; LastModifiedDate: string;
  Who: { Name: string } | null; What: { Name: string; Type?: string } | null;
  Account: { Id: string; Name: string; Sales_Rep__c: string | null } | null;
};

const BRAND = "Id, Name, Website, Website_Domain__c, Industry, Description, BillingCity, BillingCountry, NumberOfEmployees, " +
  "Prospect_Score__c, Prospect_Signals__c, Prospect_Conflict__c, Research_Status__c, Reviewed_By__c, Last_Researched__c, " +
  "Sales_Rep__c, Claimed_On__c, Last_Outreach__c, CreatedDate, LastModifiedDate, Added_By__c, Changed_By__c";
const CONTACT = "Id, FirstName, LastName, Name, Title, Email, Phone, MobilePhone, Description, AccountId, Account.Id, Account.Name, Account.Sales_Rep__c, CreatedDate, LastModifiedDate, Added_By__c, Changed_By__c";
const DEAL = "Id, Name, StageName, Amount, CloseDate, NextStep, Description, Partnership_Tier__c, Draft_Status__c, Probability, " +
  "AccountId, Account.Id, Account.Name, Account.Sales_Rep__c, LastModifiedDate, CreatedDate, Client__c, Client__r.Name, Client__r.Confidential__c, " +
  "Client__r.Sales_Rep__c, Sales_Rep__c, Started_On__c, Added_By__c, Changed_By__c";
const CLIENT = "Id, Name, Sport__c, Region__c, Pitch__c, Ask__c, Partner_Categories__c, Confidential__c, Sales_Rep__c, Active__c, CreatedDate, LastModifiedDate, Added_By__c, Changed_By__c";
const INSIGHT = "Id, Name, Account__c, Account__r.Name, Contact__c, Contact__r.Name, Contact__r.Title, Client__c, Client__r.Name, " +
  "Client__r.Confidential__c, Client__r.Sales_Rep__c, Kind__c, Regions__c, Sports__c, Timing__c, Summary__c, Quote__c, Captured_On__c, CreatedDate, LastModifiedDate, Added_By__c, Changed_By__c";

export type Client = Audit & {
  Id: string; Name: string; Sport__c: string | null; Region__c: string | null; Pitch__c: string | null; Ask__c: string | null;
  Partner_Categories__c: string | null; Confidential__c: boolean; Sales_Rep__c: string | null; Active__c: boolean; CreatedDate: string;
};
export type Insight = Audit & {
  Id: string; Name: string; Account__c: string; Account__r: { Name: string } | null; Contact__c: string | null;
  Contact__r: { Name: string; Title: string | null } | null; Client__c: string | null;
  Client__r: { Name: string; Confidential__c: boolean; Sales_Rep__c: string | null } | null; Kind__c: string | null;
  Regions__c: string | null; Sports__c: string | null; Timing__c: string | null; Summary__c: string | null; Quote__c: string | null;
  Captured_On__c: string | null; CreatedDate: string;
};

/** A confidential client is only named to the manager and the reps who work it. */
export function canSee(user: User, c: { Confidential__c: boolean; Sales_Rep__c: string | null } | null | undefined, dealRep?: string | null) {
  return !c || !c.Confidential__c || user.role === "manager" || (!!user.rep && (c.Sales_Rep__c === user.rep || dealRep === user.rep));
}
export const clientLabel = (user: User, d: { Client__r: Deal["Client__r"]; Sales_Rep__c?: string | null }) =>
  !d.Client__r ? "No client" : canSee(user, d.Client__r, d.Sales_Rep__c) ? d.Client__r.Name : "another client (confidential)";
/** Tasks, deals and contacts on the user's deals (ownership is per brand x client). */
const myDeals = (rep: string) => `(SELECT Id FROM Opportunity WHERE Sales_Rep__c = ${q(rep)})`;
const TASK = "Id, Subject, Status, Priority, CreatedDate, ActivityDate, Description, Outreach_Status__c, Reply_Outcome__c, " +
  "Lead_Angle__c, Gmail_Thread_Id__c, WhoId, WhatId, LastModifiedDate, Added_By__c, Changed_By__c, Who.Name, What.Name, What.Type, Account.Id, Account.Name, Account.Sales_Rep__c";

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
  const [all, deals] = await Promise.all([
    query<Brand>(`SELECT ${BRAND}, (SELECT Id FROM Contacts) FROM Account WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 2000`),
    openDeals(),
  ]);
  // Who is approaching each brand, and for which client (one brand can be pitched for several clients).
  const byBrand = new Map<string, Deal[]>();
  for (const d of deals) byBrand.set(d.AccountId, [...(byBrand.get(d.AccountId) ?? []), d]);
  const active = (b: Brand) => (byBrand.get(b.Id) ?? []).filter((d) => d.Sales_Rep__c);
  let rows = all;
  if (f.owner === "free") rows = rows.filter((b) => !active(b).length);
  else if (f.owner === "claimed") rows = rows.filter((b) => active(b).length);
  else if (f.owner === "mine") rows = rows.filter((b) => active(b).some((d) => d.Sales_Rep__c === user.rep));
  else if (f.owner && f.owner !== "all") rows = rows.filter((b) => active(b).some((d) => d.Sales_Rep__c === f.owner || d.Client__c === f.owner));
  const page = Math.max(1, f.page || 1);
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  return { total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / PAGE)), rows: shown,
    deals: Object.fromEntries(shown.map((b) => [b.Id, active(b).map((d) => ({ rep: d.Sales_Rep__c, client: clientLabel(user, d) }))])) };
}

export async function getBrand(id: string, user: User) {
  if (!isId(id)) return null;
  const [b] = await query<Brand>(`SELECT ${BRAND} FROM Account WHERE Id = ${q(id)}`);
  if (!b) return null;
  const [contacts, deals, tasks, history, insights, clients] = await Promise.all([
    query<Contact>(`SELECT ${CONTACT} FROM Contact WHERE AccountId = ${q(id)} ORDER BY LastName`),
    query<Deal>(`SELECT ${DEAL}, (SELECT Id, ContactId, Role, Contact.Name, Contact.Title FROM OpportunityContactRoles) FROM Opportunity WHERE AccountId = ${q(id)} ORDER BY CreatedDate DESC`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE AccountId = ${q(id)} ORDER BY CreatedDate DESC LIMIT 200`),
    query<{ Field: string; OldValue: string | null; NewValue: string | null; CreatedDate: string }>(
      `SELECT Field, OldValue, NewValue, CreatedDate, OpportunityId, Opportunity.Name FROM OpportunityFieldHistory WHERE Opportunity.AccountId = ${q(id)} AND Field = 'Sales_Rep__c' ORDER BY CreatedDate DESC LIMIT 20`).catch(() => []),
    query<Insight>(`SELECT ${INSIGHT} FROM Brand_Insight__c WHERE Account__c = ${q(id)} ORDER BY CreatedDate DESC`),
    listClients(user),
  ]);
  // Who at the agency is talking to whom here, newest first: one line per person.
  const dealOf = new Map(deals.map((d) => [d.Id, d]));
  const seen = new Set<string>();
  const conversations = tasks.filter((t) => t.Outreach_Status__c && t.WhoId && !seen.has(t.WhoId) && seen.add(t.WhoId)).map((t) => {
    const d = t.WhatId ? dealOf.get(t.WhatId) : undefined;
    return { contactId: t.WhoId!, contact: t.Who?.Name ?? "", rep: d?.Sales_Rep__c ?? null, client: d ? clientLabel(user, d) : "",
      status: t.Reply_Outcome__c ? `Replied: ${t.Reply_Outcome__c}` : t.Outreach_Status__c === "Drafted" ? "Draft not sent yet" : "Sent, no reply yet",
      date: t.CreatedDate, dealId: d?.Id ?? null };
  });
  const visibleInsights = insights.map((i) => ({ ...i, clientName: !i.Client__r ? null : canSee(user, i.Client__r) ? i.Client__r.Name : "another client (confidential)" }));
  return { brand: b, contacts, deals, tasks, history, conversations, insights: visibleInsights, clients,
    conflicts: Object.fromEntries(clients.map((c) => [c.Id, clientConflict(b.Industry, c)])) };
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

/** A brand in a category where the client already has a partner can't be pitched for that client. */
export function clientConflict(industry: string | null | undefined, c: Pick<Client, "Partner_Categories__c">): string | null {
  const cats = (c.Partner_Categories__c ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  const clash = cats.find((x) => (industry ?? "").toLowerCase().includes(x));
  return clash ? `Clashes with the client's existing ${clash} partner` : null;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Start outreach to a brand for one client. Ownership is per brand x client: two reps can approach one brand for
 * different clients, and the drafting workflow stops a cold email to anyone already in conversation with the agency.
 */
export async function startOutreach(user: User, brandId: string, clientId: string, repOverride?: string, auto = false): Promise<Result> {
  const rep = repOverride && user.role === "manager" ? repOverride : user.rep;
  if (!rep) return { ok: false, message: "Pick the rep who will run this outreach." };
  const [[b], [c]] = await Promise.all([
    query<Brand>(`SELECT ${BRAND} FROM Account WHERE Id = ${q(brandId)}`),
    query<Client>(`SELECT ${CLIENT} FROM Client__c WHERE Id = ${q(clientId)}`),
  ]);
  if (!b) return { ok: false, message: "Brand not found." };
  if (!c) return { ok: false, message: "Pick a client." };
  const clash = clientConflict(b.Industry, c);
  if (clash) return { ok: false, message: `${clash}. ${b.Name} can't be pitched for ${c.Name}.` };
  const key = `${b.Website_Domain__c || b.Id}--${slug(c.Name)}`;
  const [existing] = await query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Prospector_Key__c = ${q(key)} OR (AccountId = ${q(b.Id)} AND Client__c = ${q(c.Id)}) ORDER BY CreatedDate DESC LIMIT 1`);
  if (existing?.Sales_Rep__c && existing.Sales_Rep__c !== rep && user.role !== "manager" && OPEN_STAGES.includes(existing.StageName)) {
    const since = fmt(existing.Started_On__c ?? existing.CreatedDate);
    await sf("POST", "/sobjects/Task", {
      Subject: `${STOPPED}: ${rep} tried to start ${b.Name} for ${c.Name}`.slice(0, 255), WhatId: existing.Id, Status: "Completed", Priority: "Normal",
      ActivityDate: today(), Description: `${rep} tried to start outreach to ${b.Name} for ${c.Name}; ${existing.Sales_Rep__c} has been working it since ${since}.`,
    });
    return { ok: false, message: `${existing.Sales_Rep__c} has been working ${b.Name} for ${c.Name} since ${since}. Ask ${existing.Sales_Rep__c} first.` };
  }
  if (existing?.Sales_Rep__c === rep) return { ok: false, message: `${b.Name} for ${c.Name} is already ${rep === user.rep ? "yours" : rep + "'s"}.` };
  const [rt] = await query<{ Id: string }>("SELECT Id FROM RecordType WHERE SobjectType = 'Opportunity' AND DeveloperName = 'Sponsorship'");
  await composite([
    // Starting outreach by hand counts as approving the research; the automatic start only runs on approved research.
    ...(auto ? [] : [{ method: "PATCH", url: `/sobjects/Account/${b.Id}`, referenceId: "acc", body: { Research_Status__c: "Approved", Reviewed_By__c: user.name } }]),
    existing
      ? { method: "PATCH", url: `/sobjects/Opportunity/${existing.Id}`, referenceId: "deal", body: { Sales_Rep__c: rep, Started_On__c: today(), Client__c: c.Id, Draft_Status__c: "Requested" } }
      : { method: "POST", url: "/sobjects/Opportunity", referenceId: "deal", body: {
          Name: `${b.Name} - ${c.Name}`.slice(0, 120), AccountId: b.Id, StageName: "Research", Property__c: c.Name, Client__c: c.Id,
          Sales_Rep__c: rep, Started_On__c: today(), Prospector_Key__c: key, CloseDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
          Draft_Status__c: "Requested", ...(rt ? { RecordTypeId: rt.Id } : {}) } },
  ]);
  return { ok: true, message: `Outreach to ${b.Name} for ${c.Name} started (${rep}). First drafts reach ${rep === user.rep ? "your" : rep + "'s"} mailbox in a few minutes; anyone already in conversation with the agency gets an intro task instead.` };
}

async function dealById(id: string) {
  if (!isId(id)) return null;
  const [d] = await query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Id = ${q(id)}`);
  return d ?? null;
}

export async function releaseDeal(user: User, dealId: string): Promise<Result> {
  const d = await dealById(dealId);
  if (!d) return { ok: false, message: "Deal not found." };
  if (user.role !== "manager" && d.Sales_Rep__c !== user.rep) return { ok: false, message: "Only the rep on this deal or a manager can release it." };
  await sf("PATCH", `/sobjects/Opportunity/${d.Id}`, { Sales_Rep__c: null });
  await addNote(user, { whatId: d.Id, text: `${user.name} released ${d.Name}${d.Sales_Rep__c ? ` (was ${d.Sales_Rep__c})` : ""}.` });
  return { ok: true, message: `${d.Name} released.` };
}

export async function reassignDeal(user: User, dealId: string, rep: string): Promise<Result> {
  if (user.role !== "manager") return { ok: false, message: "Only a manager can reassign deals." };
  const d = await dealById(dealId);
  if (!d) return { ok: false, message: "Deal not found." };
  await sf("PATCH", `/sobjects/Opportunity/${d.Id}`, { Sales_Rep__c: rep, Started_On__c: today() });
  await addNote(user, { whatId: d.Id, text: `${user.name} reassigned ${d.Name} ${d.Sales_Rep__c ? `from ${d.Sales_Rep__c} ` : ""}to ${rep}.` });
  return { ok: true, message: `${d.Name} now belongs to ${rep}.` };
}

export async function requestDrafts(user: User, dealId: string): Promise<Result> {
  const d = await dealById(dealId);
  if (!d) return { ok: false, message: "Deal not found." };
  if (!d.Sales_Rep__c) return { ok: false, message: "Start outreach first: the deal has no rep." };
  if (user.role !== "manager" && d.Sales_Rep__c !== user.rep) return { ok: false, message: `Only ${d.Sales_Rep__c} or a manager can request drafts for this deal.` };
  await sf("PATCH", `/sobjects/Opportunity/${d.Id}`, { Draft_Status__c: "Requested" });
  return { ok: true, message: "Drafting requested." };
}

/* ----------------------------------------------------------------- clients */

/** Clients this user may see: a confidential client is hidden from reps who don't run it. */
export async function listClients(user: User, activeOnly = false) {
  const all = await query<Client>(`SELECT ${CLIENT} FROM Client__c${activeOnly ? " WHERE Active__c = true" : ""} ORDER BY Name`);
  return all.filter((c) => canSee(user, c));
}

const words = (s: string | null | undefined) => (s ?? "").toLowerCase().split(/[,;/]|\band\b/).map((x) => x.trim()).filter((x) => x.length > 1);
/** Brands that told us they want this client's region or sport, while we were pitching someone else. */
export function matchInsights(c: Pick<Client, "Id" | "Region__c" | "Sport__c">, insights: Insight[]) {
  const regions = words(c.Region__c), sports = words(c.Sport__c);
  return insights.map((i) => {
    if (i.Client__c === c.Id) return null;
    const r = words(i.Regions__c).filter((x) => regions.some((y) => y.includes(x) || x.includes(y)));
    const sp = words(i.Sports__c).filter((x) => sports.some((y) => y.includes(x) || x.includes(y)));
    return r.length || sp.length ? { insight: i, why: [...r.map((x) => `wants ${x}`), ...sp.map((x) => `interested in ${x}`)] } : null;
  }).filter(<T,>(x: T | null): x is T => !!x);
}

export async function getClient(id: string, user: User) {
  if (!isId(id)) return null;
  const [c] = await query<Client>(`SELECT ${CLIENT} FROM Client__c WHERE Id = ${q(id)}`);
  if (!c || !canSee(user, c)) return null;
  const [deals, insights] = await Promise.all([
    query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Client__c = ${q(id)} ORDER BY LastModifiedDate DESC LIMIT 500`),
    query<Insight>(`SELECT ${INSIGHT} FROM Brand_Insight__c ORDER BY CreatedDate DESC LIMIT 2000`),
  ]);
  const goBack = matchInsights(c, insights).map((m) => ({ ...m, clientName: !m.insight.Client__r ? null
    : canSee(user, m.insight.Client__r) ? m.insight.Client__r.Name : "another client (confidential)",
    approached: deals.some((d) => d.AccountId === m.insight.Account__c) }));
  return { client: c, deals, goBack, mine: user.role === "manager" || c.Sales_Rep__c === user.rep };
}

export type ClientInput = { name: string; sport: string; region: string; pitch: string; ask: string; categories: string; confidential: boolean; rep: string; active: boolean };
const clientFields = (i: ClientInput) => {
  if (!i.name.trim()) throw new Error("Give the client a name.");
  if (!i.pitch.trim()) throw new Error("Describe what the client offers: drafts can only use what the pitch says.");
  return { Name: i.name.trim().slice(0, 80), Sport__c: i.sport.trim() || null, Region__c: i.region.trim() || null, Pitch__c: i.pitch.trim(),
    Ask__c: i.ask.trim() || "a 20-minute introductory call", Partner_Categories__c: i.categories.trim() || null,
    Confidential__c: i.confidential, Sales_Rep__c: i.rep || null, Active__c: i.active };
};
export async function createClient(i: ClientInput) {
  const r: { id: string } = await sf("POST", "/sobjects/Client__c", clientFields(i));
  return r.id;
}
export async function updateClient(id: string, i: ClientInput) { await sf("PATCH", `/sobjects/Client__c/${id}`, clientFields(i)); }
export async function deleteClient(id: string) {
  const [n] = await query<{ expr0: number }>(`SELECT COUNT(Id) FROM Opportunity WHERE Client__c = ${q(id)}`);
  if (n?.expr0) throw new Error("This client has deals. Mark it inactive instead of deleting it.");
  await sf("DELETE", `/sobjects/Client__c/${id}`);
}

/* ---------------------------------------------------------- brand insights */

export type InsightInput = { brandId: string; contactId: string; clientId: string; kind: string; regions: string; sports: string; timing: string; summary: string; quote: string };
export async function addInsight(i: InsightInput) {
  if (!i.regions.trim() && !i.sports.trim() && !i.timing.trim() && !i.summary.trim()) throw new Error("Say what the brand wants: a region, sport, timing or a summary.");
  await sf("POST", "/sobjects/Brand_Insight__c", {
    Account__c: i.brandId, Contact__c: isId(i.contactId) ? i.contactId : null, Client__c: isId(i.clientId) ? i.clientId : null,
    Kind__c: ["Interested", "Not now", "Not interested"].includes(i.kind) ? i.kind : "Not now", Regions__c: i.regions.trim() || null,
    Sports__c: i.sports.trim() || null, Timing__c: i.timing.trim() || null, Summary__c: i.summary.trim().slice(0, 255) || null,
    Quote__c: i.quote.trim() || null, Captured_On__c: today(),
  });
}
export async function deleteInsight(id: string) { await sf("DELETE", `/sobjects/Brand_Insight__c/${id}`); }

/** Every open deal that has a client, for ownership views. */
async function openDeals() {
  return query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Client__c != null AND StageName IN (${OPEN_STAGES.map(q).join(",")}) LIMIT 2000`);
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
  if (f.dm === "mine" && user.rep) where.push(`AccountId IN (SELECT AccountId FROM Opportunity WHERE Sales_Rep__c = ${q(user.rep)})`);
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
        Description: `Imported by ${user.name} in the outreach portal.`, ...(r.status === "update" ? {} : { Added_By__c: user.name }) })) });
    res.forEach((x, j) => (x.success ? saved++ : errors.push(`${todo[i + j].email}: ${x.errors.map((e) => e.message).join(" ")}`)));
  }
  return { saved, errors };
}

/* ------------------------------------------------------------------- deals */

export async function listDeals(user: User, scope: string) {
  const mine = scope === "mine" && user.rep ? ` AND Sales_Rep__c = ${q(user.rep)}` : isId(scope) ? ` AND Client__c = ${q(scope)}` : "";
  return query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Client__c != null${mine} ORDER BY LastModifiedDate DESC LIMIT 1000`);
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
  if (!isId(dealId) || !isId(contactId)) throw new Error("Pick a person.");
  const [d] = await query<{ AccountId: string; OpportunityContactRoles: { records: { ContactId: string }[] } | null }>(
    `SELECT AccountId, (SELECT ContactId FROM OpportunityContactRoles) FROM Opportunity WHERE Id = ${q(dealId)}`);
  if (!d) throw new Error("That deal no longer exists.");
  if (d.OpportunityContactRoles?.records.some((r) => r.ContactId === contactId)) throw new Error("That person is already on the deal.");
  const [c] = await query<{ AccountId: string | null; Name: string }>(`SELECT AccountId, Name FROM Contact WHERE Id = ${q(contactId)}`);
  if (!c || c.AccountId !== d.AccountId) throw new Error("Only people at this deal's brand can be added.");
  await sf("POST", "/sobjects/OpportunityContactRole", { OpportunityId: dealId, ContactId: contactId, Role: role || "Decision Maker" });
  return c.Name;
}

/** A new person at the deal's brand, saved as a contact and added to the deal. */
export async function addNewPersonToDeal(dealId: string, i: Omit<ContactInput, "accountId">, role: string) {
  if (!isId(dealId)) throw new Error("That deal no longer exists.");
  const [d] = await query<{ AccountId: string }>(`SELECT AccountId FROM Opportunity WHERE Id = ${q(dealId)}`);
  if (!d) throw new Error("That deal no longer exists.");
  const id = await createContact({ ...i, accountId: d.AccountId });
  return addContactRole(dealId, id, role);
}

export async function removeContactRole(roleId: string) {
  await sf("DELETE", `/sobjects/OpportunityContactRole/${roleId}`);
}

/* ------------------------------------------------------------ tasks, notes */

export async function myTasks(user: User, show: string) {
  const done = show === "done" ? "Status = 'Completed'" : "Status != 'Completed'";
  const rows = await query<Task>(`SELECT ${TASK} FROM Task WHERE ${done} AND (NOT Subject LIKE '${STOPPED}%') ` +
    `AND (NOT Subject LIKE '${NOTE}%') ORDER BY ActivityDate ASC NULLS LAST, CreatedDate DESC LIMIT 1000`);
  if (user.role === "manager") return rows.slice(0, 300);
  // A rep's tasks: those on their deals, plus ones they added themselves (Description can't be filtered in SOQL).
  const deals = new Set((await query<{ Id: string }>(`SELECT Id FROM Opportunity WHERE Sales_Rep__c = ${q(user.rep ?? "")}`)).map((d) => d.Id));
  return rows.filter((t) => (t.WhatId && deals.has(t.WhatId)) || (t.Description ?? "").includes(`for ${user.name} in the outreach portal`)).slice(0, 300);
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
  const mine = user.rep ? ` AND WhatId IN ${myDeals(user.rep)}` : "";
  const [emails, followups, fixes] = await Promise.all([
    query<Task>(`SELECT ${TASK} FROM Task WHERE Outreach_Status__c != null${mine} ORDER BY CreatedDate DESC LIMIT 500`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Subject LIKE 'Reply from %'${mine} ORDER BY CreatedDate DESC LIMIT 200`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE (Subject LIKE 'AI draft%' OR Subject LIKE 'Already in conversation%') AND Status != 'Completed'${mine} ORDER BY CreatedDate DESC LIMIT 100`),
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
  const mine = user.rep ? ` AND WhatId IN ${myDeals(user.rep)}` : "";
  const [tasks, brands, deals, replies, clients] = await Promise.all([
    myTasks(user, "open"),
    query<Brand>(`SELECT ${BRAND} FROM Account WHERE Prospect_Score__c != null AND (Research_Status__c = null OR Research_Status__c != 'Not a Fit') ORDER BY Prospect_Score__c DESC LIMIT 2000`),
    query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Client__c != null${user.rep ? ` AND Sales_Rep__c = ${q(user.rep)}` : ""} LIMIT 1000`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Outreach_Status__c = 'Replied'${mine} ORDER BY ActivityDate DESC NULLS LAST, LastModifiedDate DESC LIMIT 5`),
    listClients(user, true),
  ]);
  // Brands not yet pitched for the rep's own clients (or any client, for a manager).
  const myClients = user.rep ? clients.filter((c) => c.Sales_Rep__c === user.rep) : clients;
  const all = await openDeals();
  const pitched = new Set(all.filter((d) => myClients.some((c) => c.Id === d.Client__c)).map((d) => d.AccountId));
  const free = brands.filter((b) => !pitched.has(b.Id) && myClients.some((c) => !clientConflict(b.Industry, c))).slice(0, 6);
  return {
    tasks, replies, deals, free, myClients,
    myBrands: [...new Set(deals.filter((d) => d.Sales_Rep__c && OPEN_STAGES.includes(d.StageName)).map((d) => d.AccountId))],
    // Discovery date: the research date when it is earlier than CreatedDate (imported history), else CreatedDate.
    newThisWeek: brands.filter((b) => Date.now() - Math.min(Date.parse(b.CreatedDate), b.Last_Researched__c ? Date.parse(`${b.Last_Researched__c}T12:00:00Z`) : Infinity) < 7 * 86400000).length,
    totalBrands: brands.length,
  };
}

export async function team() {
  const [brands, tasks, stopped, deals, intros, insights] = await Promise.all([
    query<Brand>(`SELECT ${BRAND} FROM Account WHERE Prospect_Score__c != null LIMIT 2000`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Outreach_Status__c != null ORDER BY CreatedDate DESC LIMIT 2000`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Subject LIKE '${STOPPED}%' ORDER BY CreatedDate DESC LIMIT 200`),
    query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Client__c != null LIMIT 2000`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE Subject LIKE 'Already in conversation%' ORDER BY CreatedDate DESC LIMIT 200`),
    query<{ Id: string }>("SELECT Id FROM Brand_Insight__c LIMIT 2000"),
  ]);
  const dealOf = new Map(deals.map((d) => [d.Id, d]));
  return { brands, tasks, stopped, deals, intros, insights: insights.length, clients: await listClients({ id: "team", name: "Team", role: "manager" }), dealOfTask: (t: Task) => (t.WhatId ? dealOf.get(t.WhatId) : undefined) };
}

export async function automationActivity() {
  const latest = async (soql: string) => (await query<{ CreatedDate?: string; LastModifiedDate?: string; Name?: string; Subject?: string }>(soql))[0] ?? null;
  const [brand, research, auto, contact, draft, reply, settings] = await Promise.all([
    latest("SELECT Name, CreatedDate FROM Account WHERE Prospect_Score__c != null ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Subject, CreatedDate FROM Task WHERE Subject LIKE 'Research refreshed%' ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Subject, CreatedDate FROM Task WHERE Subject LIKE 'Outreach started automatically%' ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Name, CreatedDate FROM Contact WHERE Email_Key__c != null ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Subject, CreatedDate FROM Task WHERE Outreach_Status__c != null ORDER BY CreatedDate DESC LIMIT 1"),
    latest("SELECT Subject, LastModifiedDate FROM Task WHERE Outreach_Status__c IN ('Sent','Replied') ORDER BY LastModifiedDate DESC LIMIT 1"),
    loadSettings(),
  ]);
  return { brand, research, auto, contact, draft, reply, settings };
}

export { CLAIM_DAYS };
export const fmt = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "–");

/* ------------------------------------------------------ Claude proposals */
// The Claude connector never acts directly: it files a proposal (a Salesforce task), and a person approves it here.
// The task stays as the audit trail: who proposed what through Claude, who approved or rejected it, and when.

export const PROPOSAL = "Claude proposal: ";
export type Proposal =
  | { kind: "start_outreach"; by: string; brandId: string; clientId: string; rep?: string; why: string }
  | { kind: "brand_insight"; by: string; insight: InsightInput; why: string };

export async function propose(user: User, p: Proposal, title: string, brandId: string) {
  const r = await sf<{ id: string }>("POST", "/sobjects/Task", {
    Subject: `${PROPOSAL}${title}`.slice(0, 255), Status: "Not Started", Priority: "Normal", WhatId: brandId,
    Description: `${user.name} asked Claude for this. Nothing happens until someone approves it in the outreach portal.\n\nClaude's reason: ${p.why}\n\npayload: ${JSON.stringify(p)}`.slice(0, 32000),
  });
  return r.id;
}

const payloadOf = (t: Task): Proposal | null => {
  const line = (t.Description ?? "").split("\n").reverse().find((l) => l.startsWith("payload: "));
  try { return line ? JSON.parse(line.slice(9)) : null; } catch { return null; }
};

export async function listProposals(user: User, open = true) {
  const rows = await query<Task>(`SELECT ${TASK} FROM Task WHERE Subject LIKE '${PROPOSAL}%'${open ? " AND Status != 'Completed'" : ""} ORDER BY CreatedDate DESC LIMIT 100`);
  return rows.map((t) => ({ task: t, p: payloadOf(t) })).filter((x) => x.p && (user.role === "manager" || x.p.by === user.id));
}

export async function decideProposal(user: User, taskId: string, approve: boolean): Promise<Result> {
  const [t] = await query<Task>(`SELECT ${TASK} FROM Task WHERE Id = ${q(taskId)} AND Subject LIKE '${PROPOSAL}%'`);
  const p = t && payloadOf(t);
  if (!t || !p) return { ok: false, message: "That proposal no longer exists." };
  if (t.Status === "Completed") return { ok: false, message: "That proposal was already decided." };
  if (user.role !== "manager" && p.by !== user.id) return { ok: false, message: "Only the person who asked Claude, or a manager, can decide this." };
  let result: Result = { ok: true, message: "Rejected. Nothing was changed." };
  if (approve) {
    if (p.kind === "start_outreach") {
      const proposer = (await listUsers()).find((u) => u.id === p.by) ?? user;
      result = await startOutreach(user.role === "manager" ? user : proposer, p.brandId, p.clientId, user.role === "manager" ? (p.rep ?? proposer.rep) : undefined);
    } else {
      await addInsight(p.insight);
      result = { ok: true, message: "Saved to the brand's memory." };
    }
  }
  if (result.ok) await updateTask(t.Id, { Status: "Completed",
    Description: `${t.Description}\n\n${approve ? "Approved" : "Rejected"} by ${user.name} on ${today()}.${approve ? ` Result: ${result.message}` : ""}`.slice(0, 32000) });
  return result;
}

/* ---------------------------------------------------------------- research one brand */

export const RESEARCH_COST = "about $0.30–0.60";
const RESEARCH_ASKED = "Research requested by ";
const RESEARCH_DONE = "Research refreshed";
const RESEARCH_TIMEOUT_MS = 15 * 60000;
const dailyResearchLimit = () => Math.max(0, Number(optional("RESEARCH_DAILY_LIMIT") ?? 10) || 0);

export type ResearchState = { running: boolean; startedAt: string | null; today: boolean; failed: boolean;
  finished: { at: string; subject: string; summary: string; recent: boolean } | null };

/** Whether research for this brand is running, finished or stalled today (one run per brand per day keeps AI costs down).
 *  A run with no result after 15 minutes counts as failed, and can be started again. */
export async function researchState(brandId: string): Promise<ResearchState> {
  const ts = await query<{ Subject: string; CreatedDate: string; Description: string | null }>(
    `SELECT Subject, CreatedDate, Description FROM Task WHERE WhatId = ${q(brandId)} AND CreatedDate = TODAY AND (Subject LIKE '${RESEARCH_ASKED}%' OR Subject LIKE '${RESEARCH_DONE}%') ORDER BY CreatedDate DESC`);
  const asked = ts.find((t) => t.Subject.startsWith(RESEARCH_ASKED));
  const done = ts.find((t) => t.Subject.startsWith(RESEARCH_DONE));
  const waiting = !!asked && (!done || done.CreatedDate < asked.CreatedDate);
  const failed = waiting && Date.now() - Date.parse(asked!.CreatedDate) > RESEARCH_TIMEOUT_MS;
  return {
    running: waiting && !failed, startedAt: asked?.CreatedDate ?? null, failed, today: !!done && !failed,
    finished: done ? { at: done.CreatedDate, subject: done.Subject, summary: (done.Description ?? "").split("\n\n")[0], recent: Date.now() - Date.parse(done.CreatedDate) < 60 * 60000 } : null,
  };
}

/** Managers, reps working the brand, and any rep while nobody is working it yet. */
export async function canResearch(user: User, b: Brand, deals: { Sales_Rep__c: string | null; StageName?: string }[]) {
  if (user.role === "manager") return true;
  if (!user.rep) return false;
  const working = deals.filter((d) => d.Sales_Rep__c && (!d.StageName || OPEN_STAGES.includes(d.StageName))).map((d) => d.Sales_Rep__c);
  if (b.Sales_Rep__c === user.rep || working.includes(user.rep)) return true;
  return !b.Sales_Rep__c && working.length === 0;
}

/** Ask the research workflow to re-research one brand. Logged as a task, which is also the daily limit's count. */
export async function requestResearch(user: User, brandId: string): Promise<Result> {
  if (!isId(brandId)) return { ok: false, message: "That brand no longer exists." };
  const [b] = await query<Brand>(`SELECT ${BRAND} FROM Account WHERE Id = ${q(brandId)}`);
  if (!b) return { ok: false, message: "That brand no longer exists." };
  const deals = await query<{ Sales_Rep__c: string | null; StageName: string }>(`SELECT Sales_Rep__c, StageName FROM Opportunity WHERE AccountId = ${q(brandId)}`);
  if (!(await canResearch(user, b, deals))) return { ok: false, message: "Only a manager, or a rep working this brand, can research it." };
  if (!b.Website_Domain__c) return { ok: false, message: "Add the brand's website first: research needs it to find the right company." };
  if (b.Research_Status__c === "Not a Fit") return { ok: false, message: "This brand is marked Not a fit. Put it back on the list first." };
  const state = await researchState(brandId);
  if (state.running) return { ok: false, message: "Research for this brand is already running. Results appear here in a few minutes." };
  if (state.today) return { ok: false, message: "This brand was already researched today. Try again tomorrow." };
  const limit = dailyResearchLimit();
  const [{ expr0: used }] = await query<{ expr0: number }>(`SELECT COUNT(Id) FROM Task WHERE CreatedDate = TODAY AND Subject LIKE '${RESEARCH_ASKED}%'`);
  if (used >= limit) return { ok: false, message: `The team has used today's ${limit} research runs. Try again tomorrow.` };
  const today = new Date().toISOString().slice(0, 10);
  const log = await sf<{ id: string }>("POST", "/sobjects/Task", {
    WhatId: brandId, Subject: `${RESEARCH_ASKED}${user.name}`, Status: "Completed", Priority: "Normal", ActivityDate: today,
    Description: `Started from the portal. Claude researches the brand with web search: signals, company details and decision-makers (${RESEARCH_COST}).`,
  });
  try {
    await startWorkflow("research", { accountId: brandId });
  } catch (e) {
    await sf("DELETE", `/sobjects/Task/${log.id}`).catch(() => undefined);
    throw e;
  }
  return { ok: true, message: `Researching ${b.Name}. Company details, decision-makers, sourced facts and the score fill in here in a few minutes.` };
}

/* ---------------------------------------------------------------- start outreach automatically */

const AUTO_LOG = "Outreach started automatically";
const AUTO_USER: User = { id: "auto-start", name: "Auto-start", role: "manager" };

/** For brands a person has approved, that score high enough, have a decision-maker with an email and no deal yet:
 *  start outreach for the eligible client whose rep has the fewest open deals. Drafts still wait in Gmail for the rep. */
export async function autoStartOutreach(opts: { force?: boolean } = {}): Promise<{ started: string[]; skipped: string; enabled: boolean }> {
  const settings = await loadSettings();
  const cfg = { ...AUTO_START_DEFAULTS, ...(settings.auto_start ?? {}) };
  if (!cfg.enabled && !opts.force) return { started: [], skipped: "Switched off.", enabled: false };
  const [[{ expr0: doneToday }], brands, clients, deals, reps] = await Promise.all([
    query<{ expr0: number }>(`SELECT COUNT(Id) FROM Task WHERE CreatedDate = TODAY AND Subject LIKE '${AUTO_LOG}%'`),
    query<Brand & { Contacts: { records: { Title: string | null; Email: string | null }[] } | null }>(
      `SELECT ${BRAND}, (SELECT Title, Email FROM Contacts WHERE Email != null) FROM Account WHERE Research_Status__c = 'Approved' ` +
      `AND Prospect_Score__c >= ${Number(cfg.min_score) || 0} AND Prospect_Conflict__c = null AND Id NOT IN (SELECT AccountId FROM Opportunity WHERE Client__c != null) ` +
      `ORDER BY Prospect_Score__c DESC LIMIT 50`),
    query<Client>(`SELECT ${CLIENT} FROM Client__c WHERE Active__c = true AND Sales_Rep__c != null`),
    query<{ Sales_Rep__c: string | null; StageName: string }>("SELECT Sales_Rep__c, StageName FROM Opportunity WHERE Sales_Rep__c != null LIMIT 5000"),
    listUsers().then((us) => new Set(us.filter((u) => u.rep).map((u) => u.rep!))),
  ]);
  let room = Math.max(0, cfg.per_day - doneToday);
  if (!room) return { started: [], skipped: `Today's limit of ${cfg.per_day} is used.`, enabled: cfg.enabled };
  const load = new Map<string, number>();
  for (const d of deals) if (OPEN_STAGES.includes(d.StageName)) load.set(d.Sales_Rep__c!, (load.get(d.Sales_Rep__c!) ?? 0) + 1);
  const started: string[] = [];
  for (const b of brands) {
    if (!room) break;
    if (!(b.Contacts?.records ?? []).some((c) => isDecisionMaker(c.Title, settings.decision_maker_titles))) continue; // nobody to write to yet
    const options = clients.filter((c) => reps.has(c.Sales_Rep__c!) && !clientConflict(b.Industry, c))
      .sort((x, y) => (load.get(x.Sales_Rep__c!) ?? 0) - (load.get(y.Sales_Rep__c!) ?? 0) || x.Name.localeCompare(y.Name));
    const c = options[0];
    if (!c) continue;
    const r = await startOutreach(AUTO_USER, b.Id, c.Id, c.Sales_Rep__c!, true);
    if (!r.ok) continue;
    const [deal] = await query<{ Id: string }>(`SELECT Id FROM Opportunity WHERE AccountId = ${q(b.Id)} AND Client__c = ${q(c.Id)} ORDER BY CreatedDate DESC LIMIT 1`);
    await sf("POST", "/sobjects/Task", {
      WhatId: deal?.Id ?? b.Id, Subject: `${AUTO_LOG} for ${c.Name}`.slice(0, 255), Status: "Completed", Priority: "Normal", ActivityDate: today(),
      Description: `${b.Name} scored ${b.Prospect_Score__c} (at least ${cfg.min_score}), its research was approved by ${b.Reviewed_By__c ?? "a reviewer"}, ` +
        `and nobody had approached it. ${c.Sales_Rep__c} runs it for ${c.Name}, the eligible client whose rep had the fewest open deals. Drafts go to ${c.Sales_Rep__c}'s mailbox; nothing is sent automatically.`,
    });
    load.set(c.Sales_Rep__c!, (load.get(c.Sales_Rep__c!) ?? 0) + 1);
    started.push(`${b.Name} for ${c.Name} (${c.Sales_Rep__c})`);
    room--;
  }
  return { started, skipped: started.length ? "" : "No approved brand qualifies right now.", enabled: cfg.enabled };
}

/* ---------------------------------------------------------------- a person's page */

export type PersonTask = Task & { deal?: Deal; masked?: boolean };

/** Everything about one rep: their deals, the activity on them and the clients they run. Confidential clients the
 *  viewer may not see are masked the same way as everywhere else. */
export async function personData(user: User, rep: string) {
  const [deals, tasks, clients] = await Promise.all([
    query<Deal>(`SELECT ${DEAL} FROM Opportunity WHERE Sales_Rep__c = ${q(rep)} AND Client__c != null ORDER BY Started_On__c DESC NULLS LAST LIMIT 500`),
    query<Task>(`SELECT ${TASK} FROM Task WHERE WhatId IN ${myDeals(rep)} ORDER BY CreatedDate DESC LIMIT 400`),
    query<Client>(`SELECT ${CLIENT} FROM Client__c WHERE Sales_Rep__c = ${q(rep)} ORDER BY Name`),
  ]);
  const dealOf = new Map(deals.map((d) => [d.Id, d]));
  const shown: PersonTask[] = tasks.map((t) => {
    const d = t.WhatId ? dealOf.get(t.WhatId) : undefined;
    return !d || canSee(user, d.Client__r, d.Sales_Rep__c) ? { ...t, deal: d }
      : { ...t, deal: d, masked: true, Subject: `Outreach to ${d.Account?.Name ?? "a brand"} for a confidential client`, Description: null };
  });
  return { deals, tasks: shown, clients: clients.filter((c) => canSee(user, c)) };
}
