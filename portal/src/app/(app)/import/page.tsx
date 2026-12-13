import { optional } from "@/lib/config";
import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/settings";
import { runWorkflowAction } from "@/lib/actions";
import { Card, Hidden, Notice, PageHead } from "@/components/ui";
import { Submit } from "@/components/client";
import { ImportClient } from "./import-client";

export default async function Import({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  await requireUser();
  const [sp, settings] = await Promise.all([searchParams, loadSettings()]);
  const sheet = optional("INBOX_SHEET_URL");
  return (
    <>
      <PageHead title="Import contacts" sub="Bring in exports from your contact-enrichment tool. Only people who can approve a budget are kept, and each person is stored once." />
      <Notice text={sp.notice} ok={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Upload or paste"><ImportClient /></Card>
        <div className="space-y-6">
          <Card title="Who counts as a decision-maker">
            <p className="mb-2 text-sm text-ash-600">Titles containing any of these (a manager can change the list in Settings):</p>
            <div className="flex flex-wrap gap-1.5">{settings.decision_maker_titles.map((t) => <span key={t} className="rounded-full bg-white px-3 py-1 text-[13px] text-ash-700">{t}</span>)}</div>
          </Card>
          <Card title="Shared inbox sheet">
            <p className="mb-3 text-sm text-ash-600">Prefer a spreadsheet? Paste rows into the team&apos;s inbox sheet: it is imported automatically every 15 minutes, and each row gets a status.</p>
            <div className="space-y-2">
              {sheet && <a href={sheet} target="_blank" rel="noreferrer" className="flex h-8 items-center justify-center rounded-full border border-line bg-white px-3 text-sm font-[450] text-ash-900 shadow-control hover:bg-ash-50">Open the inbox sheet ↗</a>}
              <form action={runWorkflowAction} className="[&>button]:w-full"><Hidden values={{ workflow: "contacts", from: "/import" }} /><Submit variant="secondary" pendingText="Starting…">Import from the sheet now</Submit></form>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
