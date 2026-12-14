"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as D from "./data";
import { startWorkflow, type Workflow } from "./n8n";
import { optional } from "./config";
import { endSession, listMembers, listUsers, requireUser, startSession, type User } from "./session";
import type { Member } from "./settings";
import { asActor, SalesforceError } from "./salesforce";
import { parseCsv, type Signal } from "./rules";
import { AUTO_START_DEFAULTS, loadSettings, saveSettings, type Settings } from "./settings";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const withNotice = (to: string, message: string, ok: boolean) => {
  const [path, hash] = to.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}notice=${encodeURIComponent(message.slice(0, 400))}&ok=${ok ? 1 : 0}${hash ? `#${hash}` : ""}`;
};
const friendly = (e: unknown) => (e instanceof SalesforceError || e instanceof Error ? e.message : "Something went wrong.")
  .replace(/^FIELD_CUSTOM_VALIDATION_EXCEPTION:?\s*/, "");

/** Run a change, then go back to the page with a message. Salesforce's own rule messages are shown as they are. */
async function act(form: FormData, fn: (u: User) => Promise<string | D.Result | void>, opts: { role?: "manager"; to?: string } = {}) {
  const user = await requireUser();
  const from = str(form, "from") || "/";
  if (opts.role && user.role !== opts.role) redirect(withNotice(from, "Only a manager can do that.", false));
  let msg = "Saved.", ok = true, to = from;
  try {
    const r = await asActor(user.name, () => fn(user));
    if (typeof r === "string") msg = r;
    else if (r) { msg = r.message; ok = r.ok; }
    if (ok && opts.to) to = opts.to;
  } catch (e) { msg = friendly(e); ok = false; }
  revalidatePath("/", "layout");
  redirect(withNotice(to, msg, ok));
}

/* auth */
export async function login(form: FormData) {
  const user = str(form, "user");
  if (!(await listUsers()).some((u) => u.id === user)) redirect("/login");
  await startSession(user);
  redirect("/");
}
export async function logout() { await endSession(); redirect("/login"); }

/* brands */
function brandInput(f: FormData): D.BrandInput {
  const signals: Signal[] = f.getAll("sig_type").map((t, i) => ({
    signal: String(t), text: String(f.getAll("sig_text")[i] ?? ""), url: String(f.getAll("sig_url")[i] ?? "") }));
  return { name: str(f, "name"), website: str(f, "website"), industry: str(f, "industry"), city: str(f, "city"), country: str(f, "country"),
    employees: str(f, "employees"), description: str(f, "description"), signals, status: str(f, "status") || undefined };
}
export async function createBrandAction(form: FormData) {
  const user = await requireUser();
  let id = "", err = "";
  try { id = await D.createBrand(brandInput(form), user); } catch (e) { err = friendly(e); }
  if (err) redirect(withNotice("/brands/new", err, false));
  revalidatePath("/", "layout");
  redirect(withNotice(`/brands/${id}`, "Brand added to the shared list.", true));
}
export async function updateBrandAction(form: FormData) {
  await act(form, async () => { await D.updateBrand(str(form, "id"), brandInput(form)); return "Brand saved. Score recalculated from its signals."; });
}
export async function startOutreachAction(form: FormData) {
  await act(form, async (u) => {
    const r = await D.startOutreach(u, str(form, "id"), str(form, "client"), str(form, "rep") || undefined);
    if (r.ok) try { await startWorkflow("drafts"); } catch { /* the 5-minute schedule picks it up */ }
    return r;
  });
}
export async function releaseAction(form: FormData) { await act(form, (u) => D.releaseDeal(u, str(form, "deal"))); }
export async function reassignAction(form: FormData) {
  await act(form, (u) => D.reassignDeal(u, str(form, "deal"), str(form, "rep")), { role: "manager" });
}
export async function brandStatusAction(form: FormData) {
  await act(form, async (u) => { await D.setBrandStatus(str(form, "id"), str(form, "status"), u); return `Marked as ${str(form, "status")}.`; });
}
export async function deleteBrandAction(form: FormData) {
  await act(form, async () => { await D.deleteBrand(str(form, "id")); return "Brand deleted (it is in Salesforce's recycle bin for 15 days)."; }, { role: "manager", to: "/brands" });
}
export async function draftNowAction(form: FormData) {
  await act(form, async (u) => {
    const r = await D.requestDrafts(u, str(form, "deal"));
    if (!r.ok) return r;
    await startWorkflow("drafts");
    return "Drafting started: drafts appear in the owner's mailbox within a minute or two.";
  });
}

/* clients */
const clientInput = (f: FormData): D.ClientInput => ({ name: str(f, "name"), sport: str(f, "sport"), region: str(f, "region"), pitch: str(f, "pitch"),
  ask: str(f, "ask"), categories: str(f, "categories"), confidential: str(f, "confidential") === "1", rep: str(f, "rep"), active: f.getAll("active").includes("1") });
export async function createClientAction(form: FormData) {
  await requireUser("manager");
  let id: string;
  try { id = await D.createClient(clientInput(form)); }
  catch (e) { redirect(withNotice("/clients/new", friendly(e), false)); }
  revalidatePath("/", "layout");
  redirect(withNotice(`/clients/${id}`, "Client added. Check the \"Go back to\" list: brands that already told us they want this.", true));
}
export async function updateClientAction(form: FormData) {
  await act(form, async (u) => {
    const [c] = (await D.listClients(u)).filter((x) => x.Id === str(form, "id"));
    if (u.role !== "manager" && c?.Sales_Rep__c !== u.rep) throw new Error("Only the client's rep or a manager can edit it.");
    await D.updateClient(str(form, "id"), clientInput(form)); return "Client saved. New drafts use this pitch.";
  });
}
export async function deleteClientAction(form: FormData) {
  await act(form, async () => { await D.deleteClient(str(form, "id")); return "Client deleted."; }, { role: "manager", to: "/clients" });
}

/* brand insights */
export async function addInsightAction(form: FormData) {
  await act(form, async () => {
    await D.addInsight({ brandId: str(form, "brandId"), contactId: str(form, "contactId"), clientId: str(form, "clientId"), kind: str(form, "kind"),
      regions: str(form, "regions"), sports: str(form, "sports"), timing: str(form, "timing"), summary: str(form, "summary"), quote: str(form, "quote") });
    return "Saved to the brand's memory. Clients in those regions or sports will see it in their \"Go back to\" list.";
  });
}
export async function deleteInsightAction(form: FormData) {
  await act(form, async () => { await D.deleteInsight(str(form, "id")); return "Removed."; });
}

/* contacts */
const contactInput = (f: FormData): D.ContactInput => ({ first: str(f, "first"), last: str(f, "last"), title: str(f, "title"),
  email: str(f, "email"), phone: str(f, "phone"), mobile: str(f, "mobile"), accountId: str(f, "accountId"), description: str(f, "description") });
export async function createContactAction(form: FormData) {
  await act(form, async () => { await D.createContact(contactInput(form)); return "Contact added."; });
}
export async function updateContactAction(form: FormData) {
  await act(form, async () => { await D.updateContact(str(form, "id"), contactInput(form)); return "Contact saved."; });
}
export async function deleteContactAction(form: FormData) {
  await act(form, async () => { await D.deleteContact(str(form, "id")); return "Contact deleted."; }, { to: str(form, "after") || "/contacts" });
}

/* import */
export type PreviewState = { rows?: D.ImportRow[]; error?: string; done?: { saved: number; errors: string[] } };
export async function previewImportAction(_: PreviewState, form: FormData): Promise<PreviewState> {
  await requireUser();
  try {
    const { header, rows } = parseCsv(str(form, "csv"));
    if (!rows.length) return { error: "Paste or upload a file with a header row and at least one contact." };
    if (rows.length > 2000) return { error: "Import up to 2,000 rows at a time." };
    return { rows: await D.previewImport(header, rows) };
  } catch (e) { return { error: friendly(e) }; }
}
export async function runImportAction(_: PreviewState, form: FormData): Promise<PreviewState> {
  const user = await requireUser();
  try {
    const rows = JSON.parse(str(form, "rows")) as D.ImportRow[];
    const done = await D.runImport(rows, user);
    revalidatePath("/", "layout");
    return { done, rows };
  } catch (e) { return { error: friendly(e) }; }
}

/* deals */
export async function updateDealAction(form: FormData) {
  await act(form, async () => {
    await D.updateDeal(str(form, "id"), { name: str(form, "name"), stage: str(form, "stage"), amount: str(form, "amount"),
      close: str(form, "close"), tier: str(form, "tier"), next: str(form, "next"), description: str(form, "description") });
    return "Deal saved.";
  });
}
export async function moveDealAction(form: FormData) {
  await act(form, async () => { await D.moveDeal(str(form, "id"), str(form, "stage")); return `Moved to ${str(form, "stage")}.`; });
}
export async function addRoleAction(form: FormData) {
  await act(form, async () => `${await D.addContactRole(str(form, "id"), str(form, "contactId"), str(form, "role"))} added to the deal.`);
}
export async function newPersonOnDealAction(form: FormData) {
  await act(form, async () => {
    const { accountId, ...person } = contactInput(form); // eslint-disable-line @typescript-eslint/no-unused-vars
    return `${await D.addNewPersonToDeal(str(form, "id"), person, str(form, "role"))} saved at the brand and added to the deal.`;
  });
}
export async function removeRoleAction(form: FormData) {
  await act(form, async () => { await D.removeContactRole(str(form, "roleId")); return "Removed from the deal."; });
}

/* tasks, notes */
export async function createTaskAction(form: FormData) {
  await act(form, async (u) => {
    await D.createTask(u, { subject: str(form, "subject"), due: str(form, "due"), priority: str(form, "priority"),
      whatId: str(form, "whatId"), whoId: str(form, "whoId"), description: str(form, "description") });
    return "Task added.";
  });
}
export async function completeTaskAction(form: FormData) {
  await act(form, async () => {
    const done = str(form, "done") === "1";
    await D.updateTask(str(form, "id"), { Status: done ? "Completed" : "Not Started" });
    return done ? "Done." : "Reopened.";
  });
}
export async function updateTaskAction(form: FormData) {
  await act(form, async () => {
    await D.updateTask(str(form, "id"), { Subject: str(form, "subject").slice(0, 255), ActivityDate: str(form, "due") || null,
      Priority: str(form, "priority") || "Normal", Description: str(form, "description") || null });
    return "Task saved.";
  });
}
export async function deleteTaskAction(form: FormData) {
  await act(form, async () => { await D.deleteTask(str(form, "id")); return "Deleted."; });
}
export async function setOutcomeAction(form: FormData) {
  await act(form, async () => { await D.updateTask(str(form, "id"), { Reply_Outcome__c: str(form, "outcome") }); return "Outcome updated."; });
}
export async function addNoteAction(form: FormData) {
  await act(form, async (u) => { await D.addNote(u, { whatId: str(form, "whatId"), whoId: str(form, "whoId"), text: str(form, "text") }); return "Note added."; });
}
export async function redraftAction(form: FormData) {
  await act(form, async () => {
    const r = await D.redraft(str(form, "id"));
    if (r.ok) try { await startWorkflow("drafts"); } catch { /* scheduled */ }
    return r;
  });
}

/* settings */
export async function saveSettingsAction(form: FormData) {
  await act(form, async (u) => {
    const keys = form.getAll("sig_key").map((k) => String(k).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
    const signals: Settings["signals"] = {};
    keys.forEach((k, i) => {
      const label = String(form.getAll("sig_label")[i] ?? "").trim();
      if (k && label) signals[k] = { label, weight: Math.max(0, Math.min(10, Number(form.getAll("sig_weight")[i]) || 0)) };
    });
    if (!Object.keys(signals).length) throw new Error("Keep at least one signal.");
    const titles = str(form, "titles").split("\n").map((t) => t.trim().toLowerCase()).filter(Boolean);
    if (!titles.length) throw new Error("Keep at least one decision-maker title.");
    const cur = await loadSettings();
    const num = (k: string, lo: number, hi: number, d: number) => { const v = Number(str(form, k)); return isFinite(v) && str(form, k) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
    await saveSettings({
      property: cur.property, // each client's pitch now lives on its Client record
      signals, shortlist_min_score: num("min_score", 0, 50, cur.shortlist_min_score), decision_maker_titles: [...new Set(titles)],
      discovery: { brands: num("brands", 1, 10, cur.discovery.brands), max_searches: num("searches", 1, 20, cur.discovery.max_searches) },
      drafts_per_run: num("drafts", 1, 10, cur.drafts_per_run), targets: cur.targets, members: cur.members, auto_start: cur.auto_start, sla: cur.sla,
    }, u.name);
    const n = str(form, "rescore") === "1" ? await D.rescoreAll() : -1;
    return `Settings saved. The automations use them from their next run.${n >= 0 ? ` ${n} brand score(s) updated.` : ""}`;
  }, { role: "manager" });
}

/* service levels */
export async function saveSlaAction(form: FormData) {
  await act(form, async (u) => {
    const { _id, _updatedBy, _updatedAt, ...cur } = await loadSettings(); // eslint-disable-line @typescript-eslint/no-unused-vars
    const n = (k: string, lo: number, hi: number) => { const v = Number(str(form, k)); if (!isFinite(v) || v < lo || v > hi) throw new Error(`Use a number from ${lo} to ${hi}.`); return Math.round(v); };
    const sla = { reply_hours: n("reply_hours", 1, 168), draft_days: n("draft_days", 1, 30) };
    await saveSettings({ ...cur, sla }, u.name);
    return `Service levels saved: follow up on replies within ${sla.reply_hours} hours; send drafts within ${sla.draft_days} days.`;
  }, { role: "manager" });
}

/* targets */
export async function saveTargetsAction(form: FormData) {
  await act(form, async (u) => {
    const { _id, _updatedBy, _updatedAt, ...cur } = await loadSettings(); // eslint-disable-line @typescript-eslint/no-unused-vars
    const targets: Record<string, number> = {};
    for (const [k, v] of form.entries()) {
      if (!k.startsWith("t_")) continue;
      const n = Number(String(v).replace(/[^0-9.]/g, ""));
      if (String(v).trim() && isFinite(n) && n > 0) targets[k.slice(2)] = k.slice(2) === "reply_rate" ? Math.min(100, n) / 100 : n;
    }
    await saveSettings({ ...cur, targets }, u.name);
    return `Targets saved: ${Object.keys(targets).length} metric${Object.keys(targets).length === 1 ? "" : "s"} have a monthly target.`;
  }, { role: "manager" });
}

/* automatic outreach start */
export async function saveAutoStartAction(form: FormData) {
  await act(form, async (u) => {
    const { _id, _updatedBy, _updatedAt, ...cur } = await loadSettings(); // eslint-disable-line @typescript-eslint/no-unused-vars
    const num = (k: string, lo: number, hi: number, d: number) => { const v = Number(str(form, k)); return str(form, k) && isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
    const prev = { ...AUTO_START_DEFAULTS, ...(cur.auto_start ?? {}) };
    const next = { enabled: str(form, "enabled") === "1", min_score: num("min_score", 1, 50, prev.min_score), per_day: num("per_day", 1, 20, prev.per_day) };
    await saveSettings({ ...cur, auto_start: next }, u.name);
    return next.enabled
      ? `Automatic start is on: approved brands scoring ${next.min_score}+ start outreach by themselves (up to ${next.per_day} a day), checked every 5 minutes.`
      : "Automatic start is off. Outreach starts only when someone clicks Start outreach.";
  }, { role: "manager" });
}
export async function runAutoStartAction(form: FormData) {
  await act(form, async () => {
    const r = await D.autoStartOutreach({ force: true });
    if (!r.started.length) return { ok: true, message: r.skipped };
    try { await startWorkflow("drafts"); } catch { /* the 5-minute schedule picks them up */ }
    return `Started: ${r.started.join("; ")}. Drafts reach each rep's mailbox in a few minutes.`;
  }, { role: "manager" });
}

/* team members */
async function saveMembers(members: Member[], by: string) {
  const { _id, _updatedBy, _updatedAt, ...cur } = await loadSettings(); // eslint-disable-line @typescript-eslint/no-unused-vars
  await saveSettings({ ...cur, members }, by);
}
const activeManagers = (ms: Member[]) => ms.filter((m) => m.active && m.role === "manager").length;

export async function addMemberAction(form: FormData) {
  await act(form, async (u) => {
    const name = str(form, "name").replace(/\s+/g, " ").trim();
    const role = str(form, "role") === "manager" ? "manager" : "rep";
    if (!/^[\p{L}][\p{L} .'-]{0,38}[\p{L}.]$/u.test(name)) throw new Error("Use a name of 2 to 40 letters (spaces, apostrophes, dots and hyphens are fine).");
    const members = await listMembers();
    if (members.some((m) => m.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a member called ${name}.`);
    const base = name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "member";
    let id = base, n = 2;
    while (members.some((m) => m.id === id)) id = `${base}-${n++}`;
    await saveMembers([...members, { id, name, role, active: true }], u.name);
    return `${name} added as a ${role}. They can sign in now${role === "rep" ? " and can be assigned brands, deals and clients" : ""}.`;
  }, { role: "manager" });
}

export async function updateMemberAction(form: FormData) {
  await act(form, async (u) => {
    const members = await listMembers();
    const m = members.find((x) => x.id === str(form, "id"));
    if (!m) throw new Error("That member no longer exists.");
    const next: Member = { ...m };
    if (form.has("role")) next.role = str(form, "role") === "manager" ? "manager" : "rep";
    if (form.has("active")) next.active = str(form, "active") === "1";
    if (m.id === u.id && (!next.active || next.role !== m.role)) throw new Error("You can't deactivate yourself or change your own role.");
    const after = members.map((x) => (x.id === m.id ? next : x));
    if (!activeManagers(after)) throw new Error("Keep at least one active manager.");
    await saveMembers(after, u.name);
    if (next.active !== m.active) return next.active ? `${m.name} can sign in again.` : `${m.name} is deactivated: they can't sign in, and their brands and deals keep their name.`;
    return `${m.name} is now a ${next.role}.`;
  }, { role: "manager" });
}

/* automations */
const STARTED: Record<Workflow, string> = {
  discover: "Brand discovery started: new brands appear in 2–4 minutes.",
  contacts: "Import from the inbox sheet started: results appear within a minute.",
  drafts: "Drafting started: drafts appear in mailboxes within a minute or two.",
  replies: "Checking mailboxes for sends and replies: results appear within a minute.",
};
export async function researchAgainAction(form: FormData) {
  await act(form, async (u) => D.requestResearch(u, str(form, "id")));
}

export async function runWorkflowAction(form: FormData) {
  await act(form, async (u) => {
    const w = str(form, "workflow") as Workflow;
    if (!(w in STARTED)) throw new Error("Unknown automation.");
    if (w === "discover" && (u.role !== "manager" || optional("ALLOW_DISCOVERY") !== "true"))
      throw new Error("Discovery is switched off in this demo: each run costs $0.50–2 in AI usage.");
    await startWorkflow(w);
    return STARTED[w];
  });
}

export async function searchAction(form: FormData) {
  await requireUser();
  const term = str(form, "q").trim();
  redirect(term ? `/search?q=${encodeURIComponent(term)}` : "/");
}

export async function decideProposalAction(form: FormData) {
  await act(form, async (u) => {
    const approve = str(form, "decision") === "approve";
    const r = await D.decideProposal(u, str(form, "id"), approve);
    if (r.ok && approve) try { await startWorkflow("drafts"); } catch { /* scheduled */ }
    return r;
  });
}
