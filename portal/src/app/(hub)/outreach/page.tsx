import Link from "next/link";
import { outreach, type Task } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { runWorkflow } from "@/lib/actions";
import { Badge, Card, fmtDate, Notice, PageHead, statusOf } from "@/components/ui";
import { Submit } from "@/components/submit";

function Row({ t, showRep }: { t: Task; showRep: boolean }) {
  const s = statusOf(t);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="truncate font-medium text-slate-800">{t.Subject}</div>
        <div className="text-xs text-slate-500">
          {t.Account ? <Link href={`/brands/${t.Account.Id}`} className="text-indigo-600 hover:underline">{t.Account.Name}</Link> : "—"} · {t.Who?.Name ?? "—"} · {fmtDate(t.CreatedDate)}
          {showRep && t.Account?.Sales_Rep__c ? ` · ${t.Account.Sales_Rep__c}` : ""}
        </div>
      </div>
      <span className="flex items-center gap-2">{t.Priority === "High" && t.Status !== "Completed" && <Badge tone="red">High priority</Badge>}<Badge tone={s.tone}>{s.label}</Badge></span>
    </li>
  );
}

export default async function Outreach({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const { notice, ok } = await searchParams;
  const tasks = await outreach(user);
  const todo = tasks.filter((t) => t.Status !== "Completed");
  const done = tasks.filter((t) => t.Status === "Completed");
  const showRep = user.role === "manager";
  return (
    <>
      <PageHead title={showRep ? "All outreach" : "My outreach"} sub="Drafts wait in the mailbox until a person sends them. Replies are read and sorted automatically.">
        <form action={runWorkflow}><input type="hidden" name="workflow" value="replies" /><input type="hidden" name="from" value="/outreach" /><Submit variant="secondary" pendingText="Checking…">Check for replies now</Submit></form>
      </PageHead>
      <Notice text={notice} ok={ok} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`To do (${todo.length})`}>
          {todo.length ? <ul className="divide-y divide-slate-100">{todo.map((t) => <Row key={t.Id} t={t} showRep={showRep} />)}</ul> : <p className="text-sm text-slate-500">Nothing waiting. Claim a brand to start.</p>}
        </Card>
        <Card title={`Sent and replied (${done.length})`}>
          {done.length ? <ul className="divide-y divide-slate-100">{done.map((t) => <Row key={t.Id} t={t} showRep={showRep} />)}</ul> : <p className="text-sm text-slate-500">Nothing sent yet.</p>}
        </Card>
      </div>
    </>
  );
}
