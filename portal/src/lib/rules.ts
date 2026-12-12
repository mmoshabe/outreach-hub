// Shared rules, identical to the n8n workflows' code: what counts as a decision-maker, how a brand is scored.
import type { Settings } from "./settings";

export type Signal = { signal: string; text: string; url?: string };

export function normDomain(v: string | null | undefined): string {
  return (v || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
}

export function emailDomain(email: string): string {
  return normDomain(email.split("@")[1] || "");
}

export function isDecisionMaker(title: string | null | undefined, titles: string[]): boolean {
  const s = (title || "").toLowerCase().replace(/&/g, " ");
  const words = new Set(s.replace(/,/g, " ").split(/\s+/));
  return titles.some((d) => (d.includes(" ") ? s.includes(d) : words.has(d)));
}

export function parseSignals(raw: string | null | undefined): Signal[] {
  return (raw || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^\[([^\]]+)\]\s*(.*?)(?:\s*\((https?:\/\/[^)\s]+)\))?$/);
    return m ? { signal: m[1], text: m[2], url: m[3] } : { signal: "note", text: l };
  });
}

export function formatSignals(signals: Signal[]): string {
  return signals.filter((s) => s.text.trim())
    .map((s) => `[${s.signal}] ${s.text.trim()}${s.url?.trim() ? ` (${s.url.trim()})` : ""}`).join("\n").slice(0, 32000);
}

/** Score = sum of the weights of the distinct signal types a brand shows (as in the discovery workflow). */
export function score(signals: Signal[], settings: Settings): number {
  return [...new Set(signals.map((s) => s.signal))].reduce((t, k) => t + (settings.signals[k]?.weight ?? 0), 0);
}

export function conflictFor(industry: string | null | undefined, settings: Settings): string | null {
  const clash = settings.property.existing_partner_categories.find((c) => c && (industry || "").toLowerCase().includes(c.toLowerCase()));
  return clash ? `Clashes with the property's existing ${clash} partner` : null;
}

export const CLAIM_DAYS = 60;
export const daysSince = (d: string | null | undefined) => (d ? Math.floor((Date.now() - Date.parse(d)) / 86400000) : Infinity);

/** Who holds a brand right now: a claim lapses after 60 days without outreach. */
export function holder(b: { Sales_Rep__c: string | null; Claimed_On__c: string | null; Last_Outreach__c: string | null }): string | null {
  if (!b.Sales_Rep__c) return null;
  return daysSince(b.Last_Outreach__c ?? b.Claimed_On__c) < CLAIM_DAYS ? b.Sales_Rep__c : null;
}

/** Minimal CSV parser: quoted fields, commas or tabs, header row. */
export function parseCsv(text: string): { header: string[]; rows: string[][] } {
  const lines: string[][] = [];
  const delim = (text.split("\n")[0] || "").includes("\t") ? "\t" : ",";
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) lines.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) lines.push(row);
  const [header = [], ...rows] = lines;
  return { header: header.map((h) => h.trim().toLowerCase()), rows };
}
