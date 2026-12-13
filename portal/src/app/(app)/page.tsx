import Link from "next/link";
import { dashboard, OPEN_STAGES } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { completeTaskAction } from "@/lib/actions";
import { metricByKey, monthWindow, monthsWindow, run, delta, fmtValue } from "@/lib/metrics";
import { loadSettings } from "@/lib/settings";
import { Chart } from "@/components/chart";
import { Gauge } from "@/components/gauge";
import { Badge, Card, Empty, fmtDate, fmtMoney, Hidden, Notice, PageHead, Score, Stat, StatStrip, statusOf } from "@/components/ui";

export default async function Home({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const { notice, ok } = await searchParams;
  const sent = metricByKey("emails_sent")!;
  const [d, monthly, thisMonth, lastMonth, settings] = await Promise.all([
    dashboard(user), run(user, { metric: sent, win: monthsWindow(9) }),
    run(user, { metric: sent, win: monthWindow(0), breakdown: "client" }), run(user, { metric: sent, win: monthWindow(1) }), loadSettings(),
  ]);
  const tKey = ["replies", "interested", "emails_sent", "brands_approached", "reply_rate"].find((k) => settings.targets?.[k]) ?? "reply_rate";
  const tMetric = metricByKey(tKey)!, tValue = settings.targets?.[tKey];
  const tNow = await run(user, { metric: tMetric, win: monthWindow(0) });
  const md = delta(thisMonth.total, lastMonth.total, "count");
  const open = d.deals.filter((x) => OPEN_STAGES.includes(x.StageName));
  const overdue = d.tasks.filter((t) => t.ActivityDate && t.ActivityDate < new Date().toISOString().slice(0, 10));
  return (
    <>
      <PageHead crumb="Home" title={`Welcome back, ${user.name}`} sub={user.role === "manager" ? "Here is the whole team's prospecting today." : "Here is what needs you today."} />
      <Notice text={notice} ok={ok} />
      <StatStrip>
        <Stat label={user.role === "manager" ? "Brands in outreach" : "Brands I'm approaching"} value={d.myBrands.length} href={user.rep ? "/brands?owner=mine" : "/brands?owner=claimed"} />
        <Stat label="Open tasks" value={d.tasks.length} hint={overdue.length ? `${overdue.length} overdue` : "none overdue"} href="/tasks" />
        <Stat label="Open deals" value={open.length} hint={fmtMoney(open.reduce((s, x) => s + (x.Amount ?? 0), 0))} href="/deals" />
        <Stat label="Brands on the list" value={d.totalBrands} hint={`${d.newThisWeek} new this week`} href="/brands" />
      </StatStrip>
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <section className="grid overflow-hidden rounded-xl border border-line md:grid-cols-[minmax(0,1fr)_200px] lg:col-span-2">
          <div className="min-w-0 px-4 pb-2 pt-3">
            <div className="flex items-start justify-between gap-4">
              <Link href="/metrics/emails_sent?period=1y&grain=month" className="text-lg font-[450] hover:text-ink-700">Emails sent</Link>
              <div className="text-right"><div className="text-[28px] font-[420] leading-8 tabular-nums">{fmtValue(thisMonth.total, "count")}</div>
                {md && <div className="text-xs text-ash-500"><span className={md.up ? "text-[#386338]" : "text-[#bd1823]"}>{md.up ? "↑" : "↓"} {md.text}</span> vs last month</div>}</div>
            </div>
            <Chart labels={monthly.labels.map((l) => l.split(" ")[0])} series={[{ name: "Emails sent", values: monthly.series[0].values }]} type="bar" height={180} highlight={monthly.labels.length - 1} axis={false} />
          </div>
          <div className="border-t border-line px-4 py-3 md:border-l md:border-t-0">
            <div className="mb-2 text-sm font-[450]">By client</div>
            <ul className="divide-y divide-line text-sm">
              {thisMonth.series.filter((x) => x.total).slice(0, 5).map((x) => <li key={x.name} className="flex justify-between gap-2 py-1.5"><span className="truncate text-ash-600">{x.name}</span><span className="tabular-nums">{x.total}</span></li>)}
              {!thisMonth.series.some((x) => x.total) && <li className="py-1.5 text-ash-500">None this month yet</li>}
            </ul>
          </div>
        </section>
        <Link href={tValue ? "/targets" : `/metrics/${tKey}`} className="flex flex-col items-center justify-center rounded-xl border border-line px-4 py-4 text-center transition-colors hover:bg-ash-50">
          <div className="text-lg font-[450]">{tMetric.name}</div>
          <div className="mb-3 text-sm text-ash-500">{monthWindow(0).title}{tValue ? " vs target" : ""}</div>
          {tValue ? <><Gauge value={(tNow.total ?? 0) / tValue} /><div className="mt-2 text-sm text-ash-600"><span className="font-[450] text-ash-900">{fmtValue(tNow.total, tMetric.unit)}</span> of {fmtValue(tValue, tMetric.unit)}</div></>
            : <><div className="text-[34px] font-[420] leading-10 tabular-nums">{fmtValue(tNow.total, tMetric.unit)}</div><div className="mt-2 text-xs text-ash-500">{user.role === "manager" ? "Set a monthly target on the Targets page" : "No target set yet"}</div></>}
        </Link>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Needs you" action={<Link href="/tasks" className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">All tasks</Link>} pad={false}>
          {d.tasks.length ? (
            <ul className="divide-y divide-line">
              {d.tasks.slice(0, 8).map((t) => {
                const s = statusOf(t);
                return (
                  <li key={t.Id} className="flex items-center gap-3 px-5 py-3">
                    <form action={completeTaskAction}><Hidden values={{ id: t.Id, done: "1", from: "/" }} /><button className="size-4 rounded-full border border-ash-300 transition-colors hover:border-ink-500 hover:bg-ink-50" title="Mark done" aria-label="Mark done" /></form>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-[450] text-ash-800">{t.Subject}</div>
                      <div className="text-xs text-ash-500">{t.Account ? <Link className="hover:underline" href={`/brands/${t.Account.Id}`}>{t.Account.Name}</Link> : "—"}{t.Who ? ` · ${t.Who.Name}` : ""}{t.ActivityDate ? ` · due ${fmtDate(t.ActivityDate)}` : ""}</div>
                    </div>
                    {t.Priority === "High" && <Badge tone="red">High</Badge>}
                    {s.label !== "To do" && <Badge tone={s.tone}>{s.label}</Badge>}
                  </li>
                );
              })}
            </ul>
          ) : <div className="p-5"><Empty>Nothing waiting. Open a brand below to start outreach.</Empty></div>}
        </Card>
        <Card title="Latest replies" action={<Link href="/inbox?tab=replies" className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">Inbox</Link>}>
          {d.replies.length ? <ul className="space-y-3 text-sm">{d.replies.map((t) => (
            <li key={t.Id}><div className="flex items-center justify-between gap-2"><span className="truncate font-[450]">{t.Who?.Name ?? t.Account?.Name ?? "—"}</span><Badge tone={t.Reply_Outcome__c === "Interested" ? "green" : "blue"}>{t.Reply_Outcome__c}</Badge></div>
              <div className="text-xs text-ash-500">{t.Who ? `${t.Account?.Name} · ` : ""}{fmtDate(t.ActivityDate ?? t.LastModifiedDate)}</div></li>))}</ul>
            : <Empty>No replies yet.</Empty>}
        </Card>
        <Card className="lg:col-span-2" title={`Best brands not yet pitched for ${d.myClients.length === 1 ? d.myClients[0].Name : user.rep ? "your clients" : "any client"}`} action={<Link href="/brands?owner=free" className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">See all</Link>} pad={false}>
          {d.free.length ? <ul className="divide-y divide-line">{d.free.map((b) => (
            <li key={b.Id} className="flex items-center gap-4 px-5 py-3">
              <Score value={b.Prospect_Score__c} />
              <div className="min-w-0 flex-1"><Link href={`/brands/${b.Id}`} className="font-[450] hover:text-ink-700">{b.Name}</Link><div className="truncate text-xs text-ash-500">{b.Industry}</div></div>
              <Link href={`/brands/${b.Id}`} className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">Open</Link>
            </li>))}</ul> : <div className="p-5"><Empty>Every brand on the list is already being pitched for your clients. A manager can run discovery from Automations.</Empty></div>}
        </Card>
        <Card title="Pipeline" action={<Link href="/deals" className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">Board</Link>}>
          <ul className="space-y-2 text-sm">{OPEN_STAGES.map((st) => {
            const n = open.filter((x) => x.StageName === st).length;
            return <li key={st} className="flex items-center gap-3"><span className="w-32 text-ash-600">{st}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-ash-100"><span className="block h-full rounded-full bg-ink-500" style={{ width: open.length ? `${(100 * n) / open.length}%` : 0 }} /></span><span className="w-5 text-right tabular-nums">{n}</span></li>;
          })}</ul>
        </Card>
      </div>
    </>
  );
}
