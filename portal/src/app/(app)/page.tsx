import Link from "next/link";
import { dashboard, OPEN_STAGES } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { holder } from "@/lib/rules";
import { claimAction, completeTaskAction } from "@/lib/actions";
import { Badge, Card, Empty, fmtDate, fmtMoney, Hidden, Notice, PageHead, Score, Stat, statusOf } from "@/components/ui";
import { Submit } from "@/components/client";

export default async function Home({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const { notice, ok } = await searchParams;
  const d = await dashboard(user);
  const open = d.deals.filter((x) => OPEN_STAGES.includes(x.StageName));
  const overdue = d.tasks.filter((t) => t.ActivityDate && t.ActivityDate < new Date().toISOString().slice(0, 10));
  return (
    <>
      <PageHead title={`Welcome back, ${user.name}`} sub={user.role === "manager" ? "Here is the whole team's prospecting today." : "Here is what needs you today."} />
      <Notice text={notice} ok={ok} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={user.role === "manager" ? "Brands owned" : "My brands"} value={d.myBrands.length} href={user.rep ? "/brands?owner=mine" : "/brands?owner=claimed"} />
        <Stat label="Open tasks" value={d.tasks.length} hint={overdue.length ? `${overdue.length} overdue` : "none overdue"} href="/tasks" />
        <Stat label="Open deals" value={open.length} hint={fmtMoney(open.reduce((s, x) => s + (x.Amount ?? 0), 0))} href="/deals" />
        <Stat label="Brands on the list" value={d.totalBrands} hint={`${d.newThisWeek} new this week`} href="/brands" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Needs you" action={<Link href="/tasks" className="text-sm text-indigo-600 hover:underline">All tasks</Link>} pad={false}>
          {d.tasks.length ? (
            <ul className="divide-y divide-slate-100">
              {d.tasks.slice(0, 8).map((t) => {
                const s = statusOf(t);
                return (
                  <li key={t.Id} className="flex items-center gap-3 px-5 py-3">
                    <form action={completeTaskAction}><Hidden values={{ id: t.Id, done: "1", from: "/" }} /><button className="h-5 w-5 rounded border border-slate-300 hover:border-indigo-500 hover:bg-indigo-50" title="Mark done" aria-label="Mark done" /></form>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-800">{t.Subject}</div>
                      <div className="text-xs text-slate-500">{t.Account ? <Link className="hover:underline" href={`/brands/${t.Account.Id}`}>{t.Account.Name}</Link> : "—"}{t.Who ? ` · ${t.Who.Name}` : ""}{t.ActivityDate ? ` · due ${fmtDate(t.ActivityDate)}` : ""}</div>
                    </div>
                    {t.Priority === "High" && <Badge tone="red">High</Badge>}
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </li>
                );
              })}
            </ul>
          ) : <div className="p-5"><Empty>Nothing waiting. Claim a brand below to start outreach.</Empty></div>}
        </Card>
        <Card title="Latest replies" action={<Link href="/inbox?tab=replies" className="text-sm text-indigo-600 hover:underline">Inbox</Link>}>
          {d.replies.length ? <ul className="space-y-3 text-sm">{d.replies.map((t) => (
            <li key={t.Id}><div className="flex items-center justify-between gap-2"><span className="font-medium">{t.Who?.Name ?? "—"}</span><Badge tone={t.Reply_Outcome__c === "Interested" ? "green" : "blue"}>{t.Reply_Outcome__c}</Badge></div>
              <div className="text-xs text-slate-500">{t.Account?.Name} · {fmtDate(t.LastModifiedDate)}</div></li>))}</ul>
            : <Empty>No replies yet.</Empty>}
        </Card>
        <Card className="lg:col-span-2" title="Best brands free to claim" action={<Link href="/brands?owner=free" className="text-sm text-indigo-600 hover:underline">See all</Link>} pad={false}>
          {d.free.length ? <ul className="divide-y divide-slate-100">{d.free.map((b) => (
            <li key={b.Id} className="flex items-center gap-4 px-5 py-3">
              <Score value={b.Prospect_Score__c} />
              <div className="min-w-0 flex-1"><Link href={`/brands/${b.Id}`} className="font-medium hover:text-indigo-700">{b.Name}</Link><div className="truncate text-xs text-slate-500">{b.Industry}</div></div>
              {user.rep && !holder(b) && <form action={claimAction}><Hidden values={{ id: b.Id, from: "/" }} /><Submit pendingText="Claiming…">Claim</Submit></form>}
            </li>))}</ul> : <div className="p-5"><Empty>Every brand on the list has an owner. A manager can run discovery from Automations.</Empty></div>}
        </Card>
        <Card title="Pipeline" action={<Link href="/deals" className="text-sm text-indigo-600 hover:underline">Board</Link>}>
          <ul className="space-y-2 text-sm">{OPEN_STAGES.map((st) => {
            const n = open.filter((x) => x.StageName === st).length;
            return <li key={st} className="flex items-center gap-3"><span className="w-32 text-slate-600">{st}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-500" style={{ width: open.length ? `${(100 * n) / open.length}%` : 0 }} /></span><span className="w-5 text-right tabular-nums">{n}</span></li>;
          })}</ul>
        </Card>
      </div>
    </>
  );
}
