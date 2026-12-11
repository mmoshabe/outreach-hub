import Link from "next/link";
import { holder, team } from "@/lib/data";
import { requireUser, USERS } from "@/lib/session";
import { Card, fmtDate, PageHead, SIGNAL_LABELS } from "@/components/ui";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

export default async function Team() {
  await requireUser("manager");
  const { claimed, tasks, stopped } = await team();
  const sent = tasks.filter((t) => t.Outreach_Status__c === "Sent" || t.Outreach_Status__c === "Replied");
  const replied = tasks.filter((t) => t.Outreach_Status__c === "Replied");
  const interested = replied.filter((t) => t.Reply_Outcome__c === "Interested");
  const reps = USERS.filter((u) => u.rep).map((u) => {
    const mine = tasks.filter((t) => t.Account?.Sales_Rep__c === u.rep);
    return {
      rep: u.rep!, brands: claimed.filter((b) => holder(b) === u.rep).length,
      drafted: mine.length, sent: mine.filter((t) => t.Outreach_Status__c !== "Drafted").length,
      replies: mine.filter((t) => t.Outreach_Status__c === "Replied").length,
      interested: mine.filter((t) => t.Reply_Outcome__c === "Interested").length,
    };
  });
  const angles = [...new Set(sent.map((t) => t.Lead_Angle__c || "other"))].map((a) => {
    const s = sent.filter((t) => (t.Lead_Angle__c || "other") === a);
    return { angle: a, sent: s.length, replies: s.filter((t) => t.Outreach_Status__c === "Replied").length, interested: s.filter((t) => t.Reply_Outcome__c === "Interested").length };
  }).sort((x, y) => y.interested - x.interested || y.replies - x.replies);
  const outcomes = ["Interested", "Not now", "Declined", "Out of office", "Other"].map((o) => ({ o, n: replied.filter((t) => t.Reply_Outcome__c === o).length }));
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
  return (
    <>
      <PageHead title="Team view" sub="What everyone is working on, and what gets replies. Counted live from Salesforce." />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat label="Brands claimed" value={claimed.filter((b) => holder(b)).length} />
        <Stat label="Emails sent" value={sent.length} hint={`${tasks.length - sent.length} drafts waiting`} />
        <Stat label="Replies" value={replied.length} hint={`${pct(replied.length, sent.length)} of sent`} />
        <Stat label="Interested" value={interested.length} hint={`${pct(interested.length, sent.length)} of sent`} />
        <Stat label="Duplicates stopped" value={stopped.length} hint="second rep refused" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="By rep">
          <table className="w-full text-sm"><thead className="text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2">Rep</th><th>Brands</th><th>Drafted</th><th>Sent</th><th>Replies</th><th>Interested</th></tr></thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">{reps.map((r) => <tr key={r.rep}><td className="py-2 font-medium">{r.rep}</td><td>{r.brands}</td><td>{r.drafted}</td><td>{r.sent}</td><td>{r.replies}</td><td>{r.interested}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Which opening gets replies">
          {angles.length ? (
            <table className="w-full text-sm"><thead className="text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2">Opening angle</th><th>Sent</th><th>Replies</th><th>Interested</th></tr></thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">{angles.map((a) => <tr key={a.angle}><td className="py-2 font-medium">{SIGNAL_LABELS[a.angle] ?? a.angle}</td><td>{a.sent}</td><td>{a.replies} <span className="text-slate-400">({pct(a.replies, a.sent)})</span></td><td>{a.interested}</td></tr>)}</tbody></table>
          ) : <p className="text-sm text-slate-500">Appears once emails are sent.</p>}
          <p className="mt-3 text-xs text-slate-400">Small numbers: treat as a hint until there are dozens of emails per angle.</p>
        </Card>
        <Card title="Reply outcomes">
          <ul className="space-y-2 text-sm">{outcomes.map(({ o, n }) => (
            <li key={o} className="flex items-center gap-3"><span className="w-28 text-slate-600">{o}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-500" style={{ width: replied.length ? `${(100 * n) / replied.length}%` : 0 }} /></span><span className="w-6 text-right tabular-nums">{n}</span></li>
          ))}</ul>
        </Card>
        <Card title="Duplicate approaches stopped">
          {stopped.length ? <ul className="space-y-2 text-sm">{stopped.map((t) => <li key={t.Id}>{t.Account ? <Link className="text-indigo-600 hover:underline" href={`/brands/${t.Account.Id}`}>{t.Subject.replace("Duplicate approach stopped: ", "")}</Link> : t.Subject} <span className="text-slate-400">· {fmtDate(t.CreatedDate)}</span></li>)}</ul> : <p className="text-sm text-slate-500">None yet. When a second rep tries to claim a brand that&apos;s taken, it shows here.</p>}
        </Card>
      </div>
    </>
  );
}
