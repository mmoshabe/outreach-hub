import { optional } from "@/lib/config";
import { requireUser } from "@/lib/session";
import { runWorkflow } from "@/lib/actions";
import { Card, Notice, PageHead } from "@/components/ui";
import { Submit } from "@/components/submit";

export default async function Import({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  await requireUser();
  const { notice, ok } = await searchParams;
  const sheet = optional("INBOX_SHEET_URL");
  return (
    <>
      <PageHead title="Import contacts" sub="Exports from your contact-enrichment tool go into one shared inbox sheet; only decision-makers reach Salesforce." />
      <Notice text={notice} ok={ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><Card title="How it works">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li>Paste the export into the inbox sheet: brand domain, name, title, email, and your name.</li>
            <li>Every 15 minutes (or when you click <em>Import now</em>), the import keeps only people who can approve a budget (C-suite, founders, heads of marketing or sponsorship).</li>
            <li>Each person is stored once, on their brand, even if two reps export them.</li>
            <li>The sheet&apos;s status column says what happened to every row: imported, skipped (and why), or duplicate.</li>
          </ol>
        </Card></div>
        <Card title="Actions">
          <div className="space-y-3">
            {sheet && <a href={sheet} target="_blank" rel="noreferrer" className="block rounded-lg border border-slate-300 px-3.5 py-2 text-center text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">Open the inbox sheet ↗</a>}
            <form action={runWorkflow} className="[&>button]:w-full"><input type="hidden" name="workflow" value="contacts" /><input type="hidden" name="from" value="/import" /><Submit pendingText="Starting…">Import now</Submit></form>
          </div>
        </Card>
      </div>
    </>
  );
}
