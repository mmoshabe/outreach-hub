import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { clientLabel, OPEN_STAGES, personData, type PersonTask } from "@/lib/data";
import { delta, fmtValue, metricByKey, run, windowOf } from "@/lib/metrics";
import { listMembers, requireUser, type User } from "@/lib/session";
import { slaRate, slaReport, emptySla, type SlaLine } from "@/lib/sla";
import { Chart } from "@/components/chart";
import { DataTable } from "@/components/data-table";
import { FadeIn, PageSkeleton } from "@/components/motion";
import { Badge, Card, Empty, fmtDate, fmtMoney as money, signalShort, statusOf, Tabs, TopBar } from "@/components/ui";

type P = { params: Promise<{ name: string }>; searchParams: Promise<{ tab?: string; period?: string }> };

export default async function PersonPage(props: P) {
  const [{ name }, sp] = await Promise.all([props.params, props.searchParams]);
  return <Suspense key={`${name}-${sp.tab ?? ""}-${sp.period ?? ""}`} fallback={<PageSkeleton />}><Person name={decodeURIComponent(name)} tab={sp.tab ?? "overview"} period={PER[sp.period ?? ""] ? sp.period! : "3m"} /></Suspense>;
}

const PER: Record<string, { label: string; sub: string }> = { "1m": { label: "30 days", sub: "last 30 days" }, "3m": { label: "Quarter", sub: "last 3 months" }, "1y": { label: "Year", sub: "last 12 months" } };
const when = (t: PersonTask) => t.ActivityDate && t.ActivityDate < t.CreatedDate.slice(0, 10) ? t.ActivityDate : t.CreatedDate;

async function Person({ name, tab, period }: { name: string; tab: string; period: string }) {
  const user = await requireUser();
  const member = (await listMembers()).find((m) => m.name === name);
  if (!member) notFound();
  const base = `/people/${encodeURIComponent(name)}`;
  const rep = member.role === "rep" ? name : null;
  const back = user.role === "manager" ? { href: "/team", label: "Team view" } : { href: "/", label: "Home" };

  if (!rep) return (
    <>
      <TopBar title={name} back={back} />
      <Header name={name} role="Manager" active={member.active} />
      <Empty>{name} is a manager: they don&apos;t run outreach themselves, so there are no deals or emails to show. See the <Link href="/team" className="text-ink-600 hover:underline">Team view</Link> for everyone&apos;s numbers.</Empty>
    </>
  );

  const f: [string, string][] = [["rep", rep]];
  const m = (k: string) => metricByKey(k)!;
  const month = windowOf(period), quarter = windowOf(period === "1m" ? "3m" : period);
  const [data, sla, sent, replies, rate, interested, sentQ, repliesQ] = await Promise.all([
    personData(user, rep), slaReport(),
    run(user, { metric: m("emails_sent"), win: month, filters: f }), run(user, { metric: m("replies"), win: month, filters: f }),
    run(user, { metric: m("reply_rate"), win: month, filters: f }), run(user, { metric: m("interested"), win: month, filters: f }),
    run(user, { metric: m("emails_sent"), win: quarter, filters: f }), run(user, { metric: m("replies"), win: quarter, filters: f }),
  ]);
  const s = sla.byRep.get(rep) ?? emptySla();
  const open = data.deals.filter((d) => OPEN_STAGES.includes(d.StageName));
  const replyTasks = data.tasks.filter((t) => t.Outreach_Status__c === "Replied");

  return (
    <>
      <TopBar title={name} back={back} />
      <Header name={name} role="Rep" active={member.active}>
        {data.clients.length > 0 && <span className="text-sm text-ash-500">Runs outreach for {data.clients.map((c, i) => <span key={c.Id}>{i > 0 && ", "}<Link href={`/clients/${c.Id}`} className="text-ink-600 hover:underline">{c.Name}</Link></span>)}</span>}
      </Header>
      <Tabs active={tab} items={[
        { key: "overview", href: base, label: "Overview" },
        { key: "activity", href: `${base}?tab=activity`, label: `Activity (${data.tasks.length})` },
        { key: "replies", href: `${base}?tab=replies`, label: `Replies (${replyTasks.length})` },
        { key: "deals", href: `${base}?tab=deals`, label: `Deals (${data.deals.length})` },
      ]} />

      <FadeIn>
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="flex items-center justify-end gap-1 text-sm">
              <span className="mr-1 text-ash-500">Period</span>
              {Object.entries(PER).map(([k, v]) => <Link key={k} href={`${base}?period=${k}`} scroll={false} aria-current={k === period ? "true" : undefined}
                className={`rounded-md px-2 py-0.5 transition-colors ${k === period ? "bg-white font-[450] text-ash-900 shadow-control" : "text-ash-500 hover:bg-fill"}`}>{v.label}</Link>)}
            </div>
            <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line md:grid-cols-3 lg:grid-cols-6 [&>*]:border-line [&>*]:border-b [&>*]:border-r">
              <Kpi label="Emails sent" sub={PER[period].sub} v={fmtValue(sent.total, "count")} d={delta(sent.total, sent.prevTotal, "count")} href={`/metrics/emails_sent?period=${period}&f=rep:${encodeURIComponent(rep)}`} />
              <Kpi label="Replies" sub={PER[period].sub} v={fmtValue(replies.total, "count")} d={delta(replies.total, replies.prevTotal, "count")} href={`/metrics/replies?period=${period}&f=rep:${encodeURIComponent(rep)}`} />
              <Kpi label="Reply rate" sub={PER[period].sub} v={fmtValue(rate.total, "percent")} d={delta(rate.total, rate.prevTotal, "percent")} href={`/metrics/reply_rate?period=${period}&f=rep:${encodeURIComponent(rep)}`} />
              <Kpi label="Interested" sub={PER[period].sub} v={fmtValue(interested.total, "count")} d={delta(interested.total, interested.prevTotal, "count")} href={`/metrics/interested?period=${period}&f=rep:${encodeURIComponent(rep)}`} />
              <Kpi label="Open deals" sub={`${data.deals.filter((d) => d.StageName === "Contracted").length} won so far`} v={String(open.length)} href={`${base}?tab=deals`} />
              <Kpi label="Open pipeline" sub="value of open deals" v={money(open.reduce((a, d) => a + (d.Amount ?? 0), 0))} href={`${base}?tab=deals`} />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2" title="Emails and replies" action={<span className="text-sm text-ash-500">{period === "1y" ? "Last 12 months, by month" : "Last 3 months, by week"}</span>}>
                <Chart labels={sentQ.labels} series={[{ name: "Emails sent", values: sentQ.series[0]?.values ?? [] }, { name: "Replies", values: repliesQ.series[0]?.values ?? [] }]} height={220} legend />
              </Card>
              <Card title="Service levels" action={<Link href="/targets#sla" className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 hover:bg-fill">Change</Link>}>
                <p className="mb-3 text-xs text-ash-500">Last 90 days.</p>
                <div className="space-y-4">
                  <SlaRow title={`Follow up on replies within ${sla.cfg.reply_hours} h`} line={s.replies} unit="h" />
                  <SlaRow title={`Send drafts within ${sla.cfg.draft_days} days`} line={s.drafts} unit="d" />
                  <div>
                    <div className="flex items-center justify-between text-sm"><span className="font-[450]">Overdue tasks</span><Badge tone={s.overdue.length ? "red" : "green"}>{s.overdue.length ? `${s.overdue.length} overdue` : "None"}</Badge></div>
                    {s.overdue.slice(0, 3).map((t) => <SlaLink key={t.id} id={t.dealId} text={t.subject} note={`due ${fmtDate(t.since)}`} />)}
                  </div>
                </div>
              </Card>
            </div>

            <Card title="Recent activity" action={<Link href={`${base}?tab=activity`} className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 hover:bg-fill">All activity</Link>} pad={false}>
              {data.tasks.length ? <ul className="divide-y divide-line">{data.tasks.slice(0, 8).map((t) => <ActivityItem key={t.Id} t={t} user={user} />)}</ul>
                : <div className="p-5"><Empty>No activity yet.</Empty></div>}
            </Card>
          </div>
        )}

        {tab === "activity" && (
          <DataTable label={`${name}'s activity`} placeholder="Filter activity…" initialSort={{ col: 0, dir: "desc" }}
            columns={[{ label: "Date" }, { label: "What" }, { label: "Brand", filter: true }, { label: "Status", filter: true }]}
            rows={data.tasks.map((t) => {
              const st = statusOf(t);
              return { id: t.Id, href: t.WhatId ? `/deals/${t.WhatId}` : undefined, values: [when(t), t.Subject, t.deal?.Account?.Name ?? t.Account?.Name ?? "", st.label],
                cells: [<span key="d" className="whitespace-nowrap text-ash-600">{fmtDate(when(t))}</span>, <span key="s" className="font-[450]">{t.Subject}</span>,
                  t.deal?.Account ? <Link key="b" href={`/brands/${t.deal.Account.Id}`} className="hover:text-ink-700">{t.deal.Account.Name}</Link> : "–", <Badge key="st" tone={st.tone}>{st.label}</Badge>] };
            })} />
        )}

        {tab === "replies" && (
          <DataTable label={`Replies to ${name}`} placeholder="Filter replies…" initialSort={{ col: 0, dir: "desc" }} empty="No replies yet."
            columns={[{ label: "Date" }, { label: "Brand", filter: true }, { label: "Client", filter: true }, { label: "Outcome", filter: true }, { label: "Opening angle", filter: true }]}
            rows={replyTasks.map((t) => {
              const client = t.deal ? clientLabel(user, t.deal) : "–", angle = t.Lead_Angle__c ? signalShort(t.Lead_Angle__c) : "–";
              return { id: t.Id, href: t.WhatId ? `/deals/${t.WhatId}` : undefined, values: [when(t), t.deal?.Account?.Name ?? "", client, t.Reply_Outcome__c ?? "Unclassified", angle],
                cells: [fmtDate(when(t)), <span key="b" className="font-[450]">{t.deal?.Account?.Name ?? "–"}</span>, client,
                  <Badge key="o" tone={t.Reply_Outcome__c === "Interested" ? "green" : t.Reply_Outcome__c === "Declined" ? "red" : "grey"}>{t.Reply_Outcome__c ?? "Unclassified"}</Badge>, angle] };
            })} />
        )}

        {tab === "deals" && (
          <DataTable label={`${name}'s deals`} placeholder="Filter deals…" initialSort={{ col: 4, dir: "desc" }} empty="No deals yet."
            columns={[{ label: "Brand" }, { label: "Client", filter: true }, { label: "Stage", filter: true }, { label: "Value", align: "right" }, { label: "Started" }]}
            rows={data.deals.map((d) => ({ id: d.Id, href: `/deals/${d.Id}`, values: [d.Account?.Name ?? d.Name, clientLabel(user, d), d.StageName, d.Amount ?? null, d.Started_On__c ?? d.CreatedDate ?? null],
              cells: [<span key="n" className="font-[450]">{d.Account?.Name ?? d.Name}</span>, clientLabel(user, d), <Badge key="s" tone={d.StageName === "Contracted" ? "green" : d.StageName === "Lost" ? "grey" : "blue"}>{d.StageName}</Badge>,
                money(d.Amount), fmtDate(d.Started_On__c ?? d.CreatedDate)] }))} />
        )}
      </FadeIn>
    </>
  );
}

function Header({ name, role, active, children }: { name: string; role: string; active: boolean; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-center gap-4">
      <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-tint text-lg font-[520] text-ink-700">{name.slice(0, 1).toUpperCase()}</span>
      <div>
        <h1 className="text-[22px] font-[520] leading-7 tracking-[-0.01em]">{name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2"><Badge tone={role === "Manager" ? "violet" : "grey"}>{role}</Badge>{!active && <Badge tone="red">Deactivated</Badge>}{children}</div>
      </div>
    </div>
  );
}

function Kpi({ label, sub, v, d, href }: { label: string; sub: string; v: string; d?: { up: boolean; text: string } | null; href: string }) {
  return (
    <Link href={href} className="block px-4 py-3 transition-colors hover:bg-ash-50">
      <div className="text-sm text-ash-500">{label}</div>
      <div className="text-2xl font-[420] tabular-nums">{v}</div>
      <div className="text-xs text-ash-500">{d && d.text !== "No change" ? <><span className={d.up ? "text-[#386338]" : "text-[#bd1823]"}>{d.up ? "↑" : "↓"} {d.text}</span> vs the period before</> : sub}</div>
    </Link>
  );
}

function SlaRow({ title, line, unit }: { title: string; line: SlaLine; unit: "h" | "d" }) {
  const r = slaRate(line);
  const late = line.items.filter((i) => i.state === "late").slice(0, 3);
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-[450]">{title}</span>
        <Badge tone={r == null ? "grey" : r >= 0.9 ? "green" : r >= 0.7 ? "amber" : "red"}>{r == null ? "No data yet" : `${Math.round(r * 100)}% on time`}</Badge>
      </div>
      <div className="mt-1 text-xs text-ash-500">{line.met} on time · {line.late} late · {line.waiting} in progress</div>
      {late.map((i) => <SlaLink key={i.id} id={i.dealId} text={i.subject} note={unit === "h" ? `${i.hours} h` : `${Math.round(i.hours / 24)} days`} />)}
    </div>
  );
}

function SlaLink({ id, text, note }: { id: string | null; text: string; note: string }) {
  const body = <><span className="truncate">{text}</span><span className="shrink-0 text-[#bd1823]">{note}</span></>;
  return id ? <Link href={`/deals/${id}`} className="mt-1 flex justify-between gap-2 rounded px-1 text-xs text-ash-600 hover:bg-fill">{body}</Link>
    : <div className="mt-1 flex justify-between gap-2 px-1 text-xs text-ash-600">{body}</div>;
}

function ActivityItem({ t, user }: { t: PersonTask; user: User }) {
  const st = statusOf(t);
  return (
    <li className="flex items-center gap-3 px-5 py-2.5">
      <div className="min-w-0 flex-1">
        {t.WhatId ? <Link href={`/deals/${t.WhatId}`} className="block truncate text-sm font-[450] hover:text-ink-700">{t.Subject}</Link> : <div className="truncate text-sm font-[450]">{t.Subject}</div>}
        <div className="text-xs text-ash-500">{fmtDate(when(t))}{t.deal ? ` · ${t.deal.Account?.Name ?? ""} for ${clientLabel(user, t.deal)}` : ""}</div>
      </div>
      <Badge tone={st.tone}>{st.label}</Badge>
    </li>
  );
}
