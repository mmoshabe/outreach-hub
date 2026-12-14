import { automationActivity } from "@/lib/data";
import { optional } from "@/lib/config";
import { requireUser } from "@/lib/session";
import { runAutoStartAction, runWorkflowAction, saveAutoStartAction } from "@/lib/actions";
import { AUTO_START_DEFAULTS } from "@/lib/settings";
import { ago, Badge, Card, Hidden, inputCls, Notice, PageHead } from "@/components/ui";
import { Submit } from "@/components/client";

export default async function Automations({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const [sp, a] = await Promise.all([searchParams, automationActivity()]);
  const discovery = user.role === "manager" && optional("ALLOW_DISCOVERY") === "true";
  const flows = [
    { key: "discover", name: "Find new brands", when: "By hand (or weekly)", cost: "$0.50–2 per run", last: a.brand, lastLabel: "Newest brand",
      what: `Claude searches the web for up to ${a.settings.discovery.brands} brands showing the team's signals, keeps only facts with a source it actually found, scores them, flags partner conflicts, and adds them to the shared list.`,
      enabled: discovery, off: user.role === "manager" ? "Switched off in this demo to avoid AI costs." : "Managers run discovery." },
    { key: "research", name: "Research a brand", when: "From a brand's page", cost: "About $0.50–1.00 per brand", last: a.research, lastLabel: "Last refresh",
      what: "Research on a brand's page: Claude searches the web for that brand's company details, current decision-makers and latest signals. Only facts and people with a source it actually found are kept; empty fields are filled (never overwritten), new decision-makers are added to People, the brand is re-scored and the run is logged. One run per brand per day, and a daily cap for the team.",
      enabled: true, manual: true, off: "" },
    { key: "contacts", name: "Import from the inbox sheet", when: "Every 15 minutes", cost: "Free", last: a.contact, lastLabel: "Newest contact",
      what: "Reads new rows in the shared inbox sheet, keeps decision-makers only, stores each person once on their brand, and writes each row's outcome back to the sheet.", enabled: true },
    { key: "drafts", name: "Draft first emails", when: "Every 5 minutes", cost: "About $0.005 per draft", last: a.draft, lastLabel: "Latest draft",
      what: "When a rep starts outreach to a brand for a client, Claude drafts a personal first email to each decision-maker from the brand's sourced facts, the client's pitch and the openings that have worked best across all clients. Anyone a colleague is already talking to gets an intro task instead of a cold email. Code checks it; a passing draft goes to the owner's mailbox Drafts, never sent.", enabled: true },
    { key: "replies", name: "Track sends and replies", when: "Every 10 minutes", cost: "Under $0.01 per reply", last: a.reply, lastLabel: "Latest send or reply",
      what: "Opens only the email threads it created. Marks emails as sent once the rep sends them; when a contact replies, Claude reads it, records the outcome for the team, and gives the rep a follow-up task.", enabled: true },
  ];
  return (
    <>
      <PageHead title="Automations" sub="What runs behind the scenes. Everything runs on its own; use Run now if you don't want to wait." />
      <Notice text={sp.notice} ok={sp.ok} />
      <div className="grid gap-6 md:grid-cols-2">
        {flows.map((f) => (
          <Card key={f.key} title={f.name} action={<Badge tone={f.enabled ? "green" : "grey"}>{f.enabled ? f.when : "Off"}</Badge>}>
            <p className="text-sm text-ash-600">{f.what}</p>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-ash-500">{f.lastLabel}</dt><dd>{f.last ? `${ago(f.last.CreatedDate ?? f.last.LastModifiedDate)}` : "never"}</dd></div>
              <div><dt className="text-ash-500">AI cost</dt><dd>{f.cost}</dd></div>
            </dl>
            <div className="mt-4">{"manual" in f && f.manual
              ? <p className="text-xs text-ash-500">Managers, and reps working the brand, start it with <span className="font-[450] text-ash-700">Research</span> on the brand&apos;s page.</p>
              : f.enabled
              ? <form action={runWorkflowAction}><Hidden values={{ workflow: f.key, from: "/automations" }} /><Submit variant="secondary" pendingText="Starting…">Run now</Submit></form>
              : <p className="text-xs text-ash-500">{f.off}</p>}</div>
          </Card>
        ))}
      </div>
      <AutoStartCard cfg={{ ...AUTO_START_DEFAULTS, ...(a.settings.auto_start ?? {}) }} manager={user.role === "manager"} last={a.auto} />
      <p className="mt-6 text-xs text-ash-400">Behind the scenes: n8n runs these steps; Salesforce stores everything; Claude does the research, drafting and reading replies; Gmail holds the drafts.</p>
    </>
  );
}

function AutoStartCard({ cfg, manager, last }: { cfg: { enabled: boolean; min_score: number; per_day: number }; manager: boolean; last: { CreatedDate?: string; Subject?: string } | null }) {
  return (
    <Card className="mt-6" title="Start outreach automatically" action={<Badge tone={cfg.enabled ? "green" : "grey"}>{cfg.enabled ? "On · every 5 minutes" : "Off"}</Badge>}>
      <p className="text-sm text-ash-600">
        When a brand&apos;s research has been approved, it scores {cfg.min_score} or more, has a decision-maker with an email, and no client is pitching it yet,
        outreach starts by itself: for the eligible client whose rep has the fewest open deals, with the usual checks (partner clashes, one deal per brand and client,
        an intro instead of a cold email when a colleague already knows the person). Drafts wait in the rep&apos;s mailbox; nothing is sent automatically. Each start is logged on the deal.
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-ash-500">Last automatic start</dt><dd className="truncate">{last?.CreatedDate ? `${ago(last.CreatedDate)} · ${last.Subject?.replace(/^Outreach started automatically /, "")}` : "never"}</dd></div>
        <div><dt className="text-ash-500">AI cost</dt><dd>Drafting only: about $0.005 per draft</dd></div>
      </dl>
      {manager ? (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <form action={saveAutoStartAction} className="flex flex-wrap items-end gap-3">
            <Hidden values={{ from: "/automations" }} />
            <label className="flex h-8 items-center gap-2 text-sm"><input type="checkbox" name="enabled" value="1" defaultChecked={cfg.enabled} className="size-4 accent-ink-600" />Switched on</label>
            <label className="text-sm"><span className="mb-1 block text-ash-500">Minimum score</span><input name="min_score" type="number" min={1} max={50} defaultValue={cfg.min_score} className={`${inputCls} w-24`} /></label>
            <label className="text-sm"><span className="mb-1 block text-ash-500">At most per day</span><input name="per_day" type="number" min={1} max={20} defaultValue={cfg.per_day} className={`${inputCls} w-24`} /></label>
            <Submit pendingText="Saving…">Save</Submit>
          </form>
          <form action={runAutoStartAction}><Hidden values={{ from: "/automations" }} /><Submit variant="secondary" pendingText="Checking…">Check now</Submit></form>
        </div>
      ) : <p className="mt-4 text-xs text-ash-500">A manager switches this on or off.</p>}
    </Card>
  );
}
