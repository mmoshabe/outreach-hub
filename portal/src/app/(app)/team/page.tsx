import Link from "next/link";
import { OPEN_STAGES, team } from "@/lib/data";
import { listUsers, requireUser } from "@/lib/session";
import { slaRate, slaReport, emptySla } from "@/lib/sla";
import { DataTable } from "@/components/data-table";
import { Badge, Card, Empty, fmtDate, fmtMoney, PageHead, PersonLink, signalShort, Stat, StatStrip } from "@/components/ui";

export default async function Team() {
  await requireUser("manager");
  const USERS = await listUsers();
  const [{ brands, tasks, stopped, deals, intros, insights, clients, dealOfTask }, sla] = await Promise.all([team(), slaReport()]);
  const slaPct = (v: number | null) => (v == null ? null : Math.round(v * 100));
  const slaCell = (v: number | null, k: string) => v == null ? <span key={k} className="text-ash-400">–</span> : <Badge key={k} tone={v >= 90 ? "green" : v >= 70 ? "amber" : "red"}>{v}%</Badge>;
  const sent = tasks.filter((t) => t.Outreach_Status__c === "Sent" || t.Outreach_Status__c === "Replied");
  const replied = tasks.filter((t) => t.Outreach_Status__c === "Replied");
  const interested = replied.filter((t) => t.Reply_Outcome__c === "Interested");
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
  const open = deals.filter((d) => OPEN_STAGES.includes(d.StageName));
  const working = new Set(open.filter((d) => d.Sales_Rep__c).map((d) => d.AccountId));
  const row = (ts: typeof tasks, ds: typeof deals) => ({ brands: new Set(ds.filter((d) => d.Sales_Rep__c).map((d) => d.AccountId)).size,
    drafted: ts.filter((t) => t.Outreach_Status__c === "Drafted").length, sent: ts.filter((t) => t.Outreach_Status__c !== "Drafted").length,
    replies: ts.filter((t) => t.Outreach_Status__c === "Replied").length, interested: ts.filter((t) => t.Reply_Outcome__c === "Interested").length,
    pipeline: ds.reduce((a, d) => a + (d.Amount ?? 0), 0) });
  const reps = USERS.filter((u) => u.rep).map((u) => ({ rep: u.rep!, ...row(tasks.filter((t) => dealOfTask(t)?.Sales_Rep__c === u.rep), open.filter((d) => d.Sales_Rep__c === u.rep)) }));
  const byClient = clients.map((c) => ({ c, ...row(tasks.filter((t) => dealOfTask(t)?.Client__c === c.Id), open.filter((d) => d.Client__c === c.Id)) }));
  const angles = [...new Set(sent.map((t) => t.Lead_Angle__c || "other"))].map((a) => {
    const s = sent.filter((t) => (t.Lead_Angle__c || "other") === a);
    return { a, sent: s.length, replies: s.filter((t) => t.Outreach_Status__c === "Replied").length, interested: s.filter((t) => t.Reply_Outcome__c === "Interested").length };
  }).sort((x, y) => y.interested - x.interested || y.replies - x.replies);
  const outcomes = ["Interested", "Not now", "Declined", "Out of office", "Other"].map((o) => ({ o, n: replied.filter((t) => t.Reply_Outcome__c === o).length }));
  return (
    <>
      <PageHead title="Team view" sub="Who is working what, and what gets replies. Counted live from Salesforce." />
      <StatStrip>
        <Stat label="Brands in outreach" value={working.size} hint={`of ${brands.length} on the list`} href="/brands?owner=claimed" />
        <Stat label="Emails sent" value={sent.length} hint={`${tasks.length - sent.length} drafts waiting`} />
        <Stat label="Reply rate" value={pct(replied.length, sent.length)} hint={`${replied.length} ${replied.length === 1 ? "reply" : "replies"}`} />
        <Stat label="Interested" value={interested.length} hint={`${pct(interested.length, sent.length)} of sent`} />
        <Stat label="Open pipeline" value={fmtMoney(open.reduce((a, d) => a + (d.Amount ?? 0), 0))} hint={`${open.length} deals`} href="/deals?scope=all" />
        <Stat label="Cold emails avoided" value={intros.length + stopped.length} hint={`${intros.length} intros suggested · ${insights} brand insights`} />
      </StatStrip>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="By rep" className="lg:col-span-2" action={<span className="text-sm text-ash-500">Click a rep for their page · SLA = last 90 days</span>}>
          <DataTable label="By rep" search={false} initialSort={{ col: 7, dir: "desc" }}
            columns={[{ label: "Rep" }, { label: "Brands", align: "right" }, { label: "Drafts", align: "right" }, { label: "Sent", align: "right" }, { label: "Replies", align: "right" },
              { label: "Interested", align: "right" }, { label: "Reply rate", align: "right" }, { label: "Pipeline", align: "right" },
              { label: `Replies ≤ ${sla.cfg.reply_hours} h`, align: "right" }, { label: `Drafts sent ≤ ${sla.cfg.draft_days} d`, align: "right" }, { label: "Overdue", align: "right" }]}
            rows={reps.map((r) => {
              const s = sla.byRep.get(r.rep) ?? emptySla(), rr = slaPct(slaRate(s.replies)), dr = slaPct(slaRate(s.drafts)), rate = r.sent ? r.replies / r.sent : null;
              return { id: r.rep, href: `/people/${encodeURIComponent(r.rep)}`, values: [r.rep, r.brands, r.drafted, r.sent, r.replies, r.interested, rate, r.pipeline, rr, dr, s.overdue.length],
                cells: [<PersonLink key="n" name={r.rep} className="font-[450]" />, r.brands, r.drafted, r.sent, r.replies, r.interested, rate == null ? "–" : `${Math.round(rate * 100)}%`, fmtMoney(r.pipeline),
                  slaCell(rr, "rr"), slaCell(dr, "dr"), s.overdue.length ? <Badge key="o" tone="red">{s.overdue.length}</Badge> : 0] };
            })} />
        </Card>
        <Card title="By client">
          <DataTable label="By client" search={false} initialSort={{ col: 5, dir: "desc" }}
            columns={[{ label: "Client" }, { label: "Brands", align: "right" }, { label: "Sent", align: "right" }, { label: "Replies", align: "right" }, { label: "Interested", align: "right" }, { label: "Pipeline", align: "right" }]}
            rows={byClient.map((r) => ({ id: r.c.Id, href: `/clients/${r.c.Id}`, values: [r.c.Name, r.brands, r.sent, r.replies, r.interested, r.pipeline],
              cells: [<Link key="n" href={`/clients/${r.c.Id}`} className="font-[450] hover:text-ink-700">{r.c.Name}</Link>, r.brands, r.sent, r.replies, r.interested, fmtMoney(r.pipeline)] }))} />
        </Card>
        <Card title="Which opening gets replies (all clients)">
          {angles.length ? <DataTable label="Opening angles" search={false} initialSort={{ col: 3, dir: "desc" }}
            columns={[{ label: "Opening angle" }, { label: "Sent", align: "right" }, { label: "Replies", align: "right" }, { label: "Reply rate", align: "right" }, { label: "Interested", align: "right" }]}
            rows={angles.map((x) => ({ id: x.a, href: `/metrics/reply_rate?period=1y&by=angle`, values: [signalShort(x.a), x.sent, x.replies, x.sent ? x.replies / x.sent : null, x.interested],
              cells: [<span key="a" className="font-[450]">{signalShort(x.a)}</span>, x.sent, x.replies, pct(x.replies, x.sent), x.interested] }))} />
            : <Empty>Appears once emails are sent.</Empty>}
          <p className="mt-3 text-xs text-ash-400">Fed into every client&apos;s drafts automatically. Small numbers: treat as a hint until there are dozens of emails per angle.</p>
        </Card>
        <Card title="Reply outcomes">
          <ul className="space-y-2 text-sm">{outcomes.map(({ o, n }) => (
            <li key={o} className="flex items-center gap-3"><span className="w-28 text-ash-600">{o}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-ash-100"><span className="block h-full rounded-full bg-ink-500" style={{ width: replied.length ? `${(100 * n) / replied.length}%` : 0 }} /></span><span className="w-6 text-right tabular-nums">{n}</span></li>))}</ul>
        </Card>
        <Card title="Intros suggested instead of cold emails">
          {intros.length ? <ul className="space-y-2 text-sm">{intros.map((t) => <li key={t.Id}>{t.Account ? <Link className="text-ink-600 hover:underline" href={`/brands/${t.Account.Id}`}>{t.Subject.replace("Already in conversation: ", "")}</Link> : t.Subject} <span className="text-ash-400">· {fmtDate(t.CreatedDate)}</span></li>)}</ul>
            : <Empty>None yet. When a rep&apos;s drafts would cold-email someone a colleague is already talking to, an intro task appears instead.</Empty>}
        </Card>
        <Card title="Duplicate approaches stopped">
          {stopped.length ? <ul className="space-y-2 text-sm">{stopped.map((t) => <li key={t.Id}>{t.Account ? <Link className="text-ink-600 hover:underline" href={`/brands/${t.Account.Id}`}>{t.Subject.replace("Duplicate approach stopped: ", "")}</Link> : t.Subject} <span className="text-ash-400">· {fmtDate(t.CreatedDate)}</span></li>)}</ul>
            : <Empty>None yet. When a second rep tries to take a deal that&apos;s already being worked, it shows here.</Empty>}
        </Card>
      </div>
    </>
  );
}
