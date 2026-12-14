import "server-only";
import { query, sf } from "./salesforce";

// The team's shared settings, stored in Salesforce (Outreach_Setting__c "default") and read by every n8n run.
/** A portal team member; see Settings → Team members. */
export type Member = { id: string; name: string; role: "rep" | "manager"; active: boolean };
export type AutoStart = { enabled: boolean; min_score: number; per_day: number };
export const AUTO_START_DEFAULTS: AutoStart = { enabled: false, min_score: 8, per_day: 5 };
export type SignalDef = { label: string; weight: number };
export type Settings = {
  property: { name: string; summary: string; ask: string; existing_partner_categories: string[] };
  signals: Record<string, SignalDef>;
  shortlist_min_score: number;
  decision_maker_titles: string[];
  discovery: { brands: number; max_searches: number };
  drafts_per_run: number;
  /** Monthly targets per metric key (see lib/metrics.ts), set on the Targets page. */
  targets?: Record<string, number>;
  /** Start outreach by itself for high-scoring, approved brands (off unless a manager switches it on). */
  auto_start?: AutoStart;
  /** Service levels (see lib/sla.ts). */
  sla?: { reply_hours: number; draft_days: number };
  /** The team; missing means the defaults in lib/session.ts. */
  members?: Member[];
};

export const DEFAULTS: Settings = {
  property: {
    name: "Porto Verde FC",
    summary: "A fictional European football club with a global fan base. Front-of-shirt, sleeve, stadium naming and digital partnerships are available. Matches are broadcast in 120 countries, including the US.",
    ask: "a 20-minute introductory call",
    existing_partner_categories: ["sportswear", "airline", "beer"],
  },
  signals: {
    us_expansion: { weight: 4, label: "Entering or expanding in the US" },
    ipo: { weight: 3, label: "Preparing to go public" },
    funding: { weight: 3, label: "Raised a large round in the last 12 months" },
    global_growth: { weight: 2, label: "Fast growth outside its home market" },
    marketing_push: { weight: 2, label: "New brand or marketing push announced" },
  },
  shortlist_min_score: 5,
  decision_maker_titles: ["chief executive", "ceo", "chief marketing officer", "cmo", "chief financial officer", "cfo",
    "chief operating officer", "coo", "chief brand officer", "founder", "president"],
  discovery: { brands: 5, max_searches: 12 },
  drafts_per_run: 3,
};

type Row = { Id: string; Config_JSON__c: string | null; Updated_By_Name__c: string | null; LastModifiedDate: string };

export async function loadSettings(): Promise<Settings & { _id?: string; _updatedBy?: string | null; _updatedAt?: string }> {
  const [r] = await query<Row>("SELECT Id, Config_JSON__c, Updated_By_Name__c, LastModifiedDate FROM Outreach_Setting__c WHERE Name = 'default' LIMIT 1");
  let s: Partial<Settings> = {};
  try { s = JSON.parse(r?.Config_JSON__c || "{}"); } catch { s = {}; }
  return {
    ...DEFAULTS, ...s,
    property: { ...DEFAULTS.property, ...(s.property || {}), name: DEFAULTS.property.name },
    discovery: { ...DEFAULTS.discovery, ...(s.discovery || {}) },
    signals: s.signals && Object.keys(s.signals).length ? s.signals : DEFAULTS.signals,
    decision_maker_titles: s.decision_maker_titles?.length ? s.decision_maker_titles : DEFAULTS.decision_maker_titles,
    _id: r?.Id, _updatedBy: r?.Updated_By_Name__c, _updatedAt: r?.LastModifiedDate,
  };
}

export async function saveSettings(s: Settings, by: string) {
  const [r] = await query<{ Id: string }>("SELECT Id FROM Outreach_Setting__c WHERE Name = 'default' LIMIT 1");
  const body = { Config_JSON__c: JSON.stringify(s, null, 1), Updated_By_Name__c: by };
  if (r) await sf("PATCH", `/sobjects/Outreach_Setting__c/${r.Id}`, body);
  else await sf("POST", "/sobjects/Outreach_Setting__c", { Name: "default", ...body });
}

export const signalLabel = (s: Settings, k: string) => s.signals[k]?.label ?? k.replace(/_/g, " ");
