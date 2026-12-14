import { timingSafeEqual } from "node:crypto";
import { setting } from "@/lib/config";
import { autoStartOutreach } from "@/lib/data";
import { asActor } from "@/lib/salesforce";

// Called by the n8n drafting workflow before each run, with the shared webhook secret. Does nothing unless a
// manager has switched the automatic start on (Automations page).
export async function POST(req: Request) {
  const given = Buffer.from(req.headers.get("x-outreach-secret") ?? "");
  const want = Buffer.from(setting("OUTREACH_WEBHOOK_SECRET"));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const r = await asActor("Auto-start", () => autoStartOutreach());
  return Response.json(r);
}
