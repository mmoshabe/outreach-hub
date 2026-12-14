import "server-only";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { setting } from "./config";
import { loadSettings, type Member } from "./settings";

// Demo sign-in: team members a manager manages on Settings → Team members (stored with the team settings in
// Salesforce), and a signed HttpOnly cookie. No passwords: real sign-in would come from the company's identity provider.
export type Role = "rep" | "manager";
export type User = { id: string; name: string; role: Role; rep?: string };

/** The team before anyone edits it; also the fallback if the settings record has no members yet. */
export const DEFAULT_MEMBERS: Member[] = [
  { id: "sam", name: "Sam", role: "rep", active: true },
  { id: "priya", name: "Priya", role: "rep", active: true },
  { id: "mosh", name: "Mosh", role: "rep", active: true },
  { id: "manager", name: "Sales manager", role: "manager", active: true },
];

/** A rep's name is what Salesforce stores in Sales_Rep__c on brands, deals and clients. */
export const toUser = (m: Member): User => ({ id: m.id, name: m.name, role: m.role, ...(m.role === "rep" ? { rep: m.name } : {}) });

/** Everyone, including deactivated members (for history and the members page). */
export const listMembers = cache(async (): Promise<Member[]> => {
  const s = await loadSettings();
  return s.members?.length ? s.members : DEFAULT_MEMBERS;
});

/** Active members who can sign in. */
export const listUsers = cache(async (): Promise<User[]> => (await listMembers()).filter((m) => m.active).map(toUser));

/** Names of active reps, for pickers and filters. */
export const listReps = async () => (await listUsers()).filter((u) => u.rep).map((u) => u.rep!);

const COOKIE = "outreach_session";
const sign = (v: string) => createHmac("sha256", setting("SESSION_SECRET")).update(v).digest("base64url");

export async function startSession(userId: string) {
  const until = Date.now() + 8 * 3600 * 1000;
  const v = `${userId}.${until}`;
  (await cookies()).set(COOKIE, `${v}.${sign(v)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 8 * 3600,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, until, sig] = raw.split(".");
  if (!sig || sign(`${id}.${until}`) !== sig || Number(until) < Date.now()) return null;
  return (await listUsers()).find((u) => u.id === id) ?? null;
}

export async function requireUser(role?: Role): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (role && u.role !== role) redirect("/");
  return u;
}
