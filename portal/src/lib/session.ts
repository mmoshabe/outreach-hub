import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { setting } from "./config";

// Demo sign-in: fictional users, one shared access code, a signed HttpOnly cookie. No real accounts.
export type Role = "rep" | "manager";
export type User = { id: string; name: string; role: Role; rep?: string };

export const USERS: User[] = [
  { id: "sam", name: "Sam", role: "rep", rep: "Sam" },
  { id: "priya", name: "Priya", role: "rep", rep: "Priya" },
  { id: "mosh", name: "Mosh", role: "rep", rep: "Mosh" },
  { id: "manager", name: "Sales manager", role: "manager" },
];

const COOKIE = "outreach_session";
const sign = (v: string) => createHmac("sha256", setting("SESSION_SECRET")).update(v).digest("base64url");

export function codeMatches(code: string) {
  const a = Buffer.from(code), b = Buffer.from(setting("DEMO_ACCESS_CODE"));
  return a.length === b.length && timingSafeEqual(a, b);
}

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
  return USERS.find((u) => u.id === id) ?? null;
}

export async function requireUser(role?: Role): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (role && u.role !== role) redirect("/");
  return u;
}
