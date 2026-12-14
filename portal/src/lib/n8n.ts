import "server-only";
import { setting } from "./config";

// Starts one of the existing n8n workflows through its protected webhook. n8n answers as soon as the run starts.
export type Workflow = "discover" | "contacts" | "drafts" | "replies";

export async function startWorkflow(w: Workflow | "research", body: Record<string, string> = {}): Promise<void> {
  const r = await fetch(`${setting("N8N_WEBHOOK_BASE")}/outreach-hub-${w}`, {
    method: "POST", cache: "no-store",
    headers: { "x-outreach-secret": setting("OUTREACH_WEBHOOK_SECRET"), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`The ${w} workflow didn't start (${r.status}). Is it switched on in n8n?`);
}
