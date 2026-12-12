import Link from "next/link";
import { OPEN_STAGES, team } from "@/lib/data";
import { requireUser, USERS } from "@/lib/session";
import { holder } from "@/lib/rules";
import { Card, Empty, fmtDate, fmtMoney, PageHead, signalShort, Stat } from "@/components/ui";

export default async function Team() {
  await requireUser("manager");
  const { brands, tasks, stopped, deals } = await team();
  const sent = tasks.filter((t) => t.Outreach_Status__c === "Sent" || t.Outreach_Status__c === "Replied");
  const replied = tasks.filter((t) => t.Outreach_Status__c === "Replied");
  const interested = replied.filter((t) => t.Reply_Outcome__c === "Interested");
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
  const owned = brands.filter((b) => holder(b));
  const open = deals.filter((d) => OPEN_STAGES.includes(d.StageName));
  const reps = USERS.filter((u) => u.rep).map((u) => {
    const mine = tasks.filter((t) => t.Account?.Sales_Rep__c === u.rep);
    const s = mine.filter((t) => t.Outreach_Status__c !== "Drafted");
    return { rep: u.rep!, brands: owned.filter((b) => holder(b) === u.rep).length, drafted: mine.filter((t) => t.Outreach_Status__c === "Drafted").length,
      sent: s.length, replies: mine.filter((t) => t.Outreach_Status__c === "Replied").length, interested: mine.filter((t) => t.Reply_Outcome__c === "Interested").length,
      pipeline: open.filter((d) => d.Account?.Sales_Rep__c === u.rep).reduce((a, d) => a + (d.Amount ?? 0), 0) };
  });
  const angles = [...new Set(sent.map((t) => t.Lead_Angle__c || "other"))].map((a) => {
    const s = sent.filter((t) => (t.Lead_Angle__c || "other") === a);
    return { a, sent: s.length, replies: s.filter((t) => t.Outreach_Status__c === "Replied").length, interested: s.filter((t) => t.Reply_Outcome__c === "Interested").length };
  }).sort((x, y) => y.interested - x.interested || y.replies - x.replies);
  const outcomes = ["Interested", "Not now", "Declined", "Out of office", "Other"].map((o) => ({ o, n: replied.filter((t) => t.Reply_Outcome__c === o).length }));
  return (
    <>
      <PageHead title="Team view" sub="Who is working what, and what gets replies. Counted live from Salesforce." />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Brands owned" value={owned.length} hint={`of ${brands.length} on the list`} href="/brands?owner=claimed" />
        <Stat label="Emails sent" value={sent.length} hint={`${tasks.length - sent.length} drafts waiting`} />
        <Stat label="Reply rate" value={pct(replied.length, sent.length)} hint={`${replied.length} replies`} />
        <Stat label="Interested" value={interested.length} hint={`${pct(interested.length, sent.length)} of sent`} />
        <Stat label="Open pipeline" value={fmtMoney(open.reduce((a, d) => a + (d.Amount ?? 0), 0))} hint={`${open.length} deals`} href="/deals?scope=all" />
        <Stat label="Duplicates stopped" value={stopped.length} hint="second rep refused" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="By rep" pad={false}>
          <table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-2.5">Rep</th><th>Brands</th><th>Drafts</th><th>Sent</th><th>Replies</th><th>Interested</th><th className="pr-5">Pipeline</th></tr></thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">{reps.map((r) => <tr key={r.rep}><td className="px-5 py-2.5 font-medium"><Link href={`/brands?owner=${r.rep}`} className="hover:text-indigo-700">{r.rep}</Link></td><td>{r.brands}</td><td>{r.drafted}</td><td>{r.sent}</td><td>{r.replies}</td><td>{r.interested}</td><td className="pr-5">{fmtMoney(r.pipeline)}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Which opening gets replies">
          {angles.length ? <table className="w-full text-sm"><thead className="text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2">Opening angle</th><th>Sent</th><th>Replies</th><th>Interested</th></tr></thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">{angles.map((x) => <tr key={x.a}><td className="py-2 font-medium">{signalShort(x.a)}</td><td>{x.sent}</td><td>{x.replies} <span className="text-slate-400">({pct(x.replies, x.sent)})</span></td><td>{x.interested}</td></tr>)}</tbody></table>
            : <Empty>Appears once emails are sent.</Empty>}
          <p className="mt-3 text-xs text-slate-400">Small numbers: treat as a hint until there are dozens of emails per angle.</p>
        </Card>
        <Card title="Reply outcomes">
          <ul className="space-y-2 text-sm">{outcomes.map(({ o, n }) => (
            <li key={o} className="flex items-center gap-3"><span className="w-28 text-slate-600">{o}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-500" style={{ width: replied.length ? `${(100 * n) / replied.length}%` : 0 }} /></span><span className="w-6 text-right tabular-nums">{n}</span></li>))}</ul>
        </Card>
        <Card title="Duplicate approaches stopped">
          {stopped.length ? <ul className="space-y-2 text-sm">{stopped.map((t) => <li key={t.Id}>{t.Account ? <Link className="text-indigo-600 hover:underline" href={`/brands/${t.Account.Id}`}>{t.Subject.replace("Duplicate approach stopped: ", "")}</Link> : t.Subject} <span className="text-slate-400">· {fmtDate(t.CreatedDate)}</span></li>)}</ul>
            : <Empty>None yet. When a second rep tries to claim a brand that&apos;s taken, it shows here.</Empty>}
        </Card>
      </div>
    </>
  );
}
