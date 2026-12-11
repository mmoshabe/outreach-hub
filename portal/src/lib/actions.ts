"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { claim } from "./data";
import { startWorkflow, type Workflow } from "./n8n";
import { optional } from "./config";
import { codeMatches, endSession, requireUser, startSession, USERS } from "./session";
import { isId } from "./salesforce";

const back = (path: string, message: string, ok: boolean) =>
  `${path}${path.includes("?") ? "&" : "?"}notice=${encodeURIComponent(message)}&ok=${ok ? 1 : 0}`;

export async function login(form: FormData) {
  const user = String(form.get("user") || ""), code = String(form.get("code") || "");
  if (!USERS.some((u) => u.id === user) || !codeMatches(code)) redirect("/login?error=1");
  await startSession(user);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function claimBrand(form: FormData) {
  const user = await requireUser();
  const id = String(form.get("id") || "");
  const from = String(form.get("from") || "/");
  if (!isId(id)) redirect(back(from, "Brand not found.", false));
  let result;
  try {
    result = await claim(user, id);
  } catch (e) {
    // Salesforce's own validation rules are the backstop: their message is shown as is.
    result = { ok: false, message: e instanceof Error ? e.message : "Salesforce refused the claim." };
  }
  if (result.ok) {
    try { await startWorkflow("drafts"); result.message = result.message.replace("within 5 minutes", "in about a minute"); } catch { /* the 5-minute schedule picks it up */ }
  }
  revalidatePath("/", "layout");
  redirect(back(from, result.message, result.ok));
}

const LABELS: Record<Workflow, string> = {
  discover: "Brand discovery started: new brands appear here in 2–4 minutes.",
  contacts: "Import started: new decision-makers appear on their brands within a minute.",
  drafts: "Drafting started: drafts appear in the mailbox within a minute.",
  replies: "Checking mailboxes for sends and replies: results appear within a minute.",
};

export async function runWorkflow(form: FormData) {
  const user = await requireUser();
  const w = String(form.get("workflow")) as Workflow;
  const from = String(form.get("from") || "/");
  if (!(w in LABELS)) redirect(back(from, "Unknown workflow.", false));
  if (w === "discover" && (user.role !== "manager" || optional("ALLOW_DISCOVERY") !== "true"))
    redirect(back(from, "Discovery is switched off in this demo (each run costs $0.50–2 in AI usage).", false));
  try {
    await startWorkflow(w);
  } catch (e) {
    redirect(back(from, e instanceof Error ? e.message : "The workflow didn't start.", false));
  }
  redirect(back(from, LABELS[w], true));
}
