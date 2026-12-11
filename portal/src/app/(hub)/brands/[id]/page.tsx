import Link from "next/link";
import { notFound } from "next/navigation";
import { brand, holder, parseSignals } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { claimBrand, runWorkflow } from "@/lib/actions";
import { Badge, Card, fmtDate, Notice, Score, SignalList, statusOf } from "@/components/ui";
import { Submit } from "@/components/submit";

export default async function BrandPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { notice, ok } = await searchParams;
  const found = await brand(id);
  if (!found) notFound();
  const { brand: b, deal, tasks } = found;
  const h = holder(b), from = `/brands/${b.Id}`;
  const outreach = tasks.filter((t) => !t.Subject.startsWith("Duplicate approach stopped"));
  const stopped = tasks.filter((t) => t.Subject.startsWith("Duplicate approach stopped"));
  return (
    <>
      <Link href="/" className="text-sm text-slate-500 hover:text-slate-800">← All brands</Link>
      <div className="mb-6 mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Score value={b.Prospect_Score__c} />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{b.Name}</h1>
            <p className="text-sm text-slate-500">{b.Website_Domain__c} · {b.Industry}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {b.Prospect_Conflict__c ? <Badge tone="red">Partner conflict</Badge> : h ? <Badge tone={h === user.rep ? "green" : "blue"}>Owner: {h === user.rep ? "you" : h} since {fmtDate(b.Claimed_On__c)}</Badge> : <Badge>Free to claim</Badge>}
          {user.role === "rep" && h !== user.rep && !b.Prospect_Conflict__c && (
            <form action={claimBrand}><input type="hidden" name="id" value={b.Id} /><input type="hidden" name="from" value={from} /><Submit pendingText="Claiming…">Claim brand</Submit></form>
          )}
        </div>
      </div>
      <Notice text={notice} ok={ok} />
      {b.Prospect_Conflict__c && <Notice text={`${b.Prospect_Conflict__c} Talk to the partnerships lead before approaching them.`} />}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Why this brand, why now"><SignalList signals={parseSignals(b.Prospect_Signals__c)} /></Card>
          <Card title="Outreach" action={(h === user.rep || user.role === "manager") && deal ? (
            <div className="flex gap-2">
              <form action={runWorkflow}><input type="hidden" name="workflow" value="drafts" /><input type="hidden" name="from" value={from} /><Submit variant="secondary" pendingText="Starting…">Draft now</Submit></form>
              <form action={runWorkflow}><input type="hidden" name="workflow" value="replies" /><input type="hidden" name="from" value={from} /><Submit variant="secondary" pendingText="Checking…">Check replies</Submit></form>
            </div>) : undefined}>
            {outreach.length ? (
              <ol className="space-y-4">
                {outreach.map((t) => {
                  const s = statusOf(t);
                  return (
                    <li key={t.Id} className="rounded-lg border border-slate-100 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-800">{t.Subject}</span><Badge tone={s.tone}>{s.label}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{t.Who?.Name ?? "—"} · {fmtDate(t.CreatedDate)}{t.Lead_Angle__c ? ` · opening: ${t.Lead_Angle__c.replace("_", " ")}` : ""}</p>
                      {t.Description && <details className="mt-2 text-sm"><summary className="cursor-pointer text-indigo-600">Show text</summary><pre className="mt-2 whitespace-pre-wrap font-sans text-slate-700">{t.Description}</pre></details>}
                    </li>
                  );
                })}
              </ol>
            ) : <p className="text-sm text-slate-500">{h ? "Drafts appear here and in the owner's mailbox a few minutes after the claim." : "Claim the brand to draft first emails to its decision-makers."}</p>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title={`Decision-makers (${b.Contacts?.records.length ?? 0})`}>
            {b.Contacts?.records.length ? (
              <ul className="space-y-3 text-sm">{b.Contacts.records.map((c) => <li key={c.Id}><div className="font-medium">{c.Name}</div><div className="text-slate-500">{c.Title}</div></li>)}</ul>
            ) : <p className="text-sm text-slate-500">None yet. <Link href="/import" className="text-indigo-600 hover:underline">Import contacts</Link>.</p>}
          </Card>
          <Card title="Deal">
            {deal ? <dl className="space-y-1 text-sm"><div className="flex justify-between"><dt className="text-slate-500">Name</dt><dd>{deal.Name}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Stage</dt><dd>{deal.StageName}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Drafts</dt><dd>{deal.Draft_Status__c ?? "–"}</dd></div></dl> : <p className="text-sm text-slate-500">Opened automatically when a rep claims the brand.</p>}
          </Card>
          {stopped.length > 0 && <Card title="Duplicate approaches stopped"><ul className="space-y-2 text-sm text-slate-600">{stopped.map((t) => <li key={t.Id}>{t.Subject.replace("Duplicate approach stopped: ", "")} <span className="text-slate-400">· {fmtDate(t.CreatedDate)}</span></li>)}</ul></Card>}
        </div>
      </div>
    </>
  );
}
