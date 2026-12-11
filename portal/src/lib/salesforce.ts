import "server-only";
import { createSign } from "node:crypto";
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

export async function sf<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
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
