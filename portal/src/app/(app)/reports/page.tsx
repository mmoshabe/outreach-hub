import Link from "next/link";
import { ChartNoAxesCombined, Clock, Plus, X } from "lucide-react";
import { requireUser } from "@/lib/session";
import { delta, DIMS, dimValues, fmtValue, metricByKey, PERIODS, run, windowOf, type MetricDef, type Result } from "@/lib/metrics";
import { Chart, Legend, type ChartSeries } from "@/components/chart";
import { PALETTE } from "@/lib/palette";
import { Picker } from "@/components/picker";
import { cx, TopBar } from "@/components/ui";

type SP = { period?: string; client?: string; rep?: string };
const M = (k: string) => metricByKey(k)!;

export default async function Report({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const period = sp.period ?? "6m";
  const win = windowOf(period, 0, ["6m", "1y", "2y"].includes(period) ? "month" : undefined);
  const monthly = windowOf(sp.period && ["1y", "2y"].includes(sp.period) ? sp.period : "6m", 0, "month");
  const href = (patch: Partial<SP>) => {
    const s = { ...sp, ...patch }; const u = new URLSearchParams();
    for (const [k, v] of Object.entries(s)) if (v) u.set(k, v);
    return `/reports${u.toString() ? `?${u}` : ""}`;
  };
  const filtersFor = (m: MetricDef) => ([["client", sp.client], ["rep", sp.rep]] as [string, string | undefined][]).filter(([d, v]) => v && m.dims.includes(d)) as [string, string][];
  const q = (k: string, extra: { breakdown?: string; compare?: boolean; w?: typeof win } = {}) => run(user, { metric: M(k), win: extra.w ?? win, filters: filtersFor(M(k)), breakdown: extra.breakdown, compare: extra.compare });

  const [emails, replies, interested, rate, discovered, approached, pipeline, intros, byRep, emailDims, dealDims] = await Promise.all([
    q("emails_sent", { compare: true }), q("replies"), q("interested"), q("reply_rate"), q("brands_discovered"), q("brands_approached"),
    q("pipeline_value"), q("intros_suggested"), q("emails_sent", { breakdown: "rep" }), dimValues(user, M("emails_sent")), dimValues(user, M("brands_approached")),
  ]);
  const tableKeys = ["drafts_written", "emails_sent", "replies", "reply_rate", "interested", "brands_discovered", "brands_approached", "intros_suggested", "pipeline_value"];
  const table = await Promise.all(tableKeys.map((k) => q(k, { w: monthly })));
  const clients = [...new Set([...emailDims.client, ...dealDims.client])].filter((c) => c !== "No client");
  const reps = [...new Set([...emailDims.rep, ...dealDims.rep])];
  const periodLabel = win.title;

  return (
    <>
      <TopBar title="Outreach key metrics" back={{ href: "/reports", label: "Reports" }}>
        <Link href="/metrics" className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-[450] text-ash-900 transition-colors hover:bg-fill">All metrics</Link>
      </TopBar>
      <div className="mx-auto max-w-[990px]">
        <ChartNoAxesCombined aria-hidden className="mt-4 size-10 text-ink-500" strokeWidth={2.2} />
        <h1 className="mt-4 text-[40px] font-[520] leading-[50px] tracking-[-0.015em]">Outreach key metrics</h1>

        {/* Steep's filter chips: label, blue value, remove; "+" adds one. */}
        <div className="sticky top-[51px] z-10 -mx-1 mt-3 flex flex-wrap items-center gap-1.5 border-t border-line bg-white/90 px-1 py-3 backdrop-blur">
          <Picker label="Time period" search={false} align="left" trigger={<ChipTrigger icon={<Clock aria-hidden className="size-3.5" />} name="Time period" value={periodLabel} />}
            groups={[{ label: "Time period", items: PERIODS.map((p) => ({ href: href({ period: p.key }), label: p.key === "1w" ? "Week" : p.key === "1m" ? "Month" : p.key === "3m" ? "Quarter" : p.key === "6m" ? "6 months" : p.key === "1y" ? "Year" : "2 years", active: win.period === p.key })) }]} />
          {sp.client !== undefined && <FilterChip name="Client" value={sp.client} options={clients} param="client" href={href} />}
          {sp.rep !== undefined && <FilterChip name="Rep" value={sp.rep} options={reps} param="rep" href={href} />}
          {(sp.client === undefined || sp.rep === undefined) && (
            <Picker label="Add filter" search={false} align="left" trigger={<span className="flex size-7 cursor-pointer items-center justify-center rounded-md text-ash-600 transition-colors hover:bg-fill"><Plus aria-hidden className="size-4" /></span>}
              groups={[{ label: "Add filter", items: [...(sp.client === undefined ? clients.map((c) => ({ href: href({ client: c }), label: c, hint: "Client" })) : []), ...(sp.rep === undefined ? reps.map((r) => ({ href: href({ rep: r }), label: r, hint: "Rep" })) : [])] }]} />
          )}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <ChartCard metric="emails_sent" title="Emails sent" sub={periodLabel} res={emails} series={[{ name: "Emails sent", values: emails.series[0].values }, { name: "Previous period", values: emails.compare!.values, color: PALETTE[1], dashed: true }]} labels />
          <ChartCard metric="replies" title="Replies" sub={periodLabel} res={replies} series={[{ name: "Replies", values: replies.series[0].values }, { name: "Interested", values: interested.series[0].values, color: PALETTE[2] }]} />
          <section className="flex flex-col rounded-xl border border-line px-4 py-3">
            <h2 className="text-lg font-[450]">Reply quality</h2><div className="text-sm text-ash-500">{periodLabel}</div>
            <Kpi metric="reply_rate" label="Reply rate" res={rate} />
            <div className="mx-2 h-px bg-line" />
            <Kpi metric="interested" label="Interested replies" res={interested} />
          </section>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ChartCard metric="brands_discovered" title="Brands discovered and approached" sub={periodLabel} res={discovered} series={[{ name: "Discovered", values: discovered.series[0].values }, { name: "Approached", values: approached.series[0].values, color: PALETTE[1] }]} />
          <ChartCard metric="emails_sent" title="Emails sent by rep" sub={periodLabel} res={byRep} type="bar" series={byRep.series.map((s, i) => ({ name: s.name, values: s.values, color: PALETTE[i % PALETTE.length] }))} />
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[["pipeline_value", "Open pipeline", pipeline], ["intros_suggested", "Intros instead of cold emails", intros], ["brands_approached", "Brands approached", approached]].map(([k, l, r]) => (
            <section key={k as string} className="rounded-xl border border-line"><Kpi metric={k as string} label={l as string} res={r as Result} /></section>
          ))}
        </div>

        <section className="mt-4 rounded-xl border border-line px-4 py-3">
          <h2 className="text-lg font-[450]">Key metrics monthly</h2><div className="text-sm text-ash-500">{monthly.title}</div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left [&_th]:font-[520]"><tr><th className="py-2 pr-3">Metric</th>{table[0].labels.map((l) => <th key={l} className="py-2 pr-3 text-right">{l}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {tableKeys.map((k, i) => (
                  <tr key={k} className="hover:bg-ash-50">
                    <td className="py-2 pr-3"><Link href={`/metrics/${k}?period=${monthly.period}&grain=month`} className="font-[450] text-ink-600 hover:underline">{M(k).name}</Link></td>
                    {table[i].series[0].values.map((v, j) => <td key={j} className="py-2 pr-3 text-right tabular-nums">{fmtValue(v, M(k).unit)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <p className="mt-3 text-xs text-ash-400">Live from Salesforce{sp.client || sp.rep ? `. Filters apply to metrics that have that dimension (${[sp.client && DIMS.client, sp.rep && DIMS.rep].filter(Boolean).join(", ")})` : ""}.</p>
      </div>
    </>
  );
}

function ChipTrigger({ icon, name, value }: { icon?: React.ReactNode; name: string; value: string }) {
  return <span className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[7px] border border-line bg-[#0000000a] pl-2 pr-1 text-sm transition-colors hover:bg-[#00000012]">{icon && <span className="text-ash-500">{icon}</span>}{name}<span className="rounded-[5px] bg-tint px-1.5 py-px font-[450] text-ink-700">{value}</span></span>;
}

function FilterChip({ name, value, options, param, href }: { name: string; value: string; options: string[]; param: "client" | "rep"; href: (p: Partial<SP>) => string }) {
  return (
    <span className="inline-flex items-center">
      <Picker label={name} align="left" radio trigger={<ChipTrigger name={name} value={value || "Any"} />} groups={[{ label: name, items: options.map((o) => ({ href: href({ [param]: o }), label: o, active: o === value })) }]} />
      <Link href={href({ [param]: undefined })} aria-label={`Remove ${name.toLowerCase()} filter`} className="-ml-px flex size-7 items-center justify-center rounded-md text-ash-500 hover:bg-fill hover:text-ash-900"><X aria-hidden className="size-3.5" /></Link>
    </span>
  );
}

function ChartCard({ metric, title, sub, res, series, type = "line", labels = false }: { metric: string; title: string; sub: string; res: Result; series: ChartSeries[]; type?: "line" | "bar"; labels?: boolean }) {
  const m = M(metric);
  return (
    <section className="min-w-0 rounded-xl border border-line px-4 pb-2 pt-3">
      <Link href={`/metrics/${metric}`} className="text-lg font-[450] hover:text-ink-700">{title}</Link>
      <div className="text-sm text-ash-500">{sub} · {fmtValue(res.total, m.unit)} total</div>
      <div className="mb-1 mt-2"><Legend series={series} /></div>
      <Chart labels={res.labels} series={series} unit={m.unit} type={type} height={210} valueLabels={labels} />
    </section>
  );
}

function Kpi({ metric, label, res }: { metric: string; label: string; res: Result }) {
  const m = M(metric), d = delta(res.total, res.prevTotal, m.unit);
  return (
    <Link href={`/metrics/${metric}`} className="flex flex-1 flex-col items-center justify-center rounded-lg px-4 py-6 text-center transition-colors hover:bg-ash-50">
      <div className="text-sm font-[450] text-ash-700">{label}</div>
      <div className="text-2xl font-[420] tabular-nums">{fmtValue(res.total, m.unit)}</div>
      {d && <div className="text-sm text-ash-500"><span className={cx("font-[450]", d.up ? "text-ash-900" : "text-[#bd1823]")}>{d.text}</span> vs last period</div>}
    </Link>
  );
}
