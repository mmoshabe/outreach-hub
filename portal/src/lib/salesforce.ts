import "server-only";
import { createSign } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { setting } from "./config";

// Server-to-server sign-in with the JWT bearer flow: the same connected app and integration user as n8n.
const API = "/services/data/v64.0";
let cached: { token: string; instance: string; until: number } | null = null;

function b64url(s: string | Buffer) {
  return Buffer.from(s).toString("base64url");
}

async function token() {
  if (cached && cached.until > Date.now()) return cached;
  const header = b64url(JSON.stringify({ alg: "RS256" }));
  const claims = b64url(JSON.stringify({
    iss: setting("SF_CLIENT_ID"), sub: setting("SF_USERNAME"),
    aud: process.env.SF_AUDIENCE || "https://login.salesforce.com", exp: Math.floor(Date.now() / 1000) + 180,
  }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const assertion = `${header}.${claims}.${b64url(signer.sign(setting("SF_PRIVATE_KEY")))}`;
  const r = await fetch(`${setting("SF_INSTANCE_URL")}/services/oauth2/token`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Salesforce sign-in failed: ${j.error_description || j.error || r.status}`);
  cached = { token: j.access_token, instance: j.instance_url, until: Date.now() + 50 * 60 * 1000 };
  return cached;
}

export class SalesforceError extends Error {}

/* ------------------------------------------------- who is making the change
 * Salesforce records every change as the one integration user, so the portal stamps Added_By__c / Changed_By__c
 * itself. Server actions, the Claude connector and the auto-start endpoint run their work inside asActor();
 * anything else falls back to the signed-in user. Explicit values in a body are never overwritten. */
const actorStore = new AsyncLocalStorage<string>();
export const asActor = <T>(name: string, fn: () => Promise<T>) => actorStore.run(name.slice(0, 80), fn);
async function actor(): Promise<string | null> {
  const a = actorStore.getStore();
  if (a) return a;
  try { const { currentUser } = await import("./session"); return (await currentUser())?.name ?? null; } catch { return null; }
}
const STAMPED = new Set(["Account", "Contact", "Opportunity", "Client__c", "Task", "Brand_Insight__c"]);
const stampRecord = (rec: Record<string, unknown>, who: string, isNew: boolean) => ({
  ...(isNew && !("Added_By__c" in rec) ? { Added_By__c: who } : {}), ...(!("Changed_By__c" in rec) ? { Changed_By__c: who } : {}), ...rec,
});
/** Adds who-did-it to a write, by URL shape: create (POST /sobjects/X), update (PATCH /sobjects/X/id),
 *  upsert by external id (PATCH /sobjects/X/Field/value: changed only) and the collection forms. */
function stamp(method: string, url: string, body: unknown, who: string): unknown {
  if (!body || typeof body !== "object" || (method !== "POST" && method !== "PATCH")) return body;
  const path = url.replace(API, "").split("?")[0].split("/").filter(Boolean);
  const b = body as Record<string, unknown>;
  if (path[0] === "sobjects" && STAMPED.has(path[1])) {
    if (method === "POST" && path.length === 2) return stampRecord(b, who, true);
    if (method === "PATCH" && path.length >= 3) return stampRecord(b, who, false);
  }
  if (path[0] === "composite" && path[1] === "sobjects" && Array.isArray(b.records)) {
    return { ...b, records: (b.records as Record<string, unknown>[]).map((r) => {
      const type = (r.attributes as { type?: string } | undefined)?.type ?? path[2];
      return type && STAMPED.has(type) ? stampRecord(r, who, method === "POST") : r;
    }) };
  }
  if (path[0] === "composite" && path.length === 1 && Array.isArray(b.compositeRequest)) {
    return { ...b, compositeRequest: (b.compositeRequest as { method: string; url: string; body?: unknown }[]).map((q) => ({ ...q, body: stamp(q.method, q.url, q.body, who) })) };
  }
  return body;
}

export async function sf<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  if (method === "POST" || method === "PATCH") { const who = await actor(); if (who) body = stamp(method, url, body, who); }
  const t = await token();
  const r = await fetch(`${t.instance}${API}${url}`, {
    method, cache: "no-store",
    headers: { authorization: `Bearer ${t.token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 204) return undefined as T;
  const j = await r.json();
  if (!r.ok) {
    const msg = Array.isArray(j) ? j.map((e: { message: string }) => e.message).join(" ") : JSON.stringify(j);
    throw new SalesforceError(msg);
  }
  return j as T;
}

export async function query<T>(soql: string): Promise<T[]> {
  const out: T[] = [];
  let next: string | null = `/query?q=${encodeURIComponent(soql)}`;
  while (next) {
    const page: { records: T[]; nextRecordsUrl?: string } = await sf("GET", next);
    out.push(...page.records);
    next = page.nextRecordsUrl ? page.nextRecordsUrl.replace(API, "") : null;
  }
  return out;
}

/** Composite request; throws if any part was rejected (Salesforce answers 200 even then). */
export async function composite(requests: { method: string; url: string; referenceId: string; body?: unknown }[]) {
  const r: { compositeResponse: { referenceId: string; httpStatusCode: number; body: unknown }[] } = await sf("POST", "/composite", {
    allOrNone: true, compositeRequest: requests.map((q) => ({ ...q, url: `${API}${q.url}` })),
  });
  const bad = r.compositeResponse.filter((x) => x.httpStatusCode >= 400)
    .flatMap((x) => (Array.isArray(x.body) ? x.body : []) as { errorCode: string; message: string }[])
    .filter((e) => e.errorCode !== "PROCESSING_HALTED");
  if (bad.length) throw new SalesforceError(bad.map((e) => e.message).join(" "));
  return r.compositeResponse;
}

export const soqlString = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
export const isId = (s: string) => /^[a-zA-Z0-9]{15,18}$/.test(s);

/** Global search across brands, contacts and deals (Salesforce SOSL). */
export async function search(term: string) {
  const clean = term.replace(/[?&|!{}[\]()^~*:\\"'+-]/g, " ").trim();
  if (clean.length < 2) return [];
  const r: { searchRecords: { attributes: { type: string }; Id: string; Name: string; [k: string]: unknown }[] } = await sf("GET",
    `/search?q=${encodeURIComponent(`FIND {${clean}*} IN ALL FIELDS RETURNING ` +
      "Account(Id, Name, Website_Domain__c, Industry, Sales_Rep__c WHERE Prospect_Score__c != null LIMIT 20), " +
      "Contact(Id, Name, Title, Email, Account.Name LIMIT 20), " +
      "Opportunity(Id, Name, StageName, Account.Name WHERE Property__c != null LIMIT 20)")}`);
  return r.searchRecords;
}

let describes: Record<string, { at: number; fields: Record<string, string[]> }> = {};
/** Active picklist values per field, cached for 10 minutes. */
export async function picklists(object: string): Promise<Record<string, string[]>> {
  const c = describes[object];
  if (c && Date.now() - c.at < 600000) return c.fields;
  const d: { fields: { name: string; picklistValues: { value: string; active: boolean }[] }[] } = await sf("GET", `/sobjects/${object}/describe`);
  const fields = Object.fromEntries(d.fields.filter((f) => f.picklistValues?.length)
    .map((f) => [f.name, f.picklistValues.filter((p) => p.active).map((p) => p.value)]));
  describes = { ...describes, [object]: { at: Date.now(), fields } };
  return fields;
}
