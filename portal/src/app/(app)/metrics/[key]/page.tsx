import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart3, ChevronLeft, ChevronRight, Filter, GitCompareArrows, LineChart, Plus, Shapes, SlidersHorizontal, Table2, X } from "lucide-react";
import { requireUser } from "@/lib/session";
import { delta, DIMS, dimValues, fmtValue, GRAINS, metricByKey, monthWindow, PERIODS, run, windowOf } from "@/lib/metrics";
import { loadSettings } from "@/lib/settings";
import { Progress } from "@/components/gauge";
import { Chart, Legend } from "@/components/chart";
import { PALETTE } from "@/lib/palette";
import { Picker } from "@/components/picker";
import { cx, TopBar } from "@/components/ui";

type SP = Record<string, string | string[] | undefined>;

export default async function MetricPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<SP> }) {
  const user = await requireUser();
  const { key } = await params;
  const sp = await searchParams;
  const metric = metricByKey(key);
  if (!metric) notFound();

  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) as string | undefined;
  const filters = ([] as string[]).concat(sp.f ?? []).map((f) => f.split(":") as [string, string]).filter(([d, v]) => d && v && metric.dims.includes(d));
  const state = { period: one("period") ?? "1m", o: one("o") ?? "0", grain: one("grain"), by: one("by"), view: one("view") ?? "line", cmp: one("cmp"), cum: one("cum"), tab: one("tab") ?? "explore" };
  const href = (patch: Partial<Record<keyof typeof state, string | undefined>> & { f?: string[] }) => {
    const s = { ...state, ...patch };
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(s)) if (v && k !== "f" && !(k === "o" && v === "0") && !(k === "view" && v === "line") && !(k === "tab" && v === "explore") && !(k === "period" && v === "1m")) u.set(k, String(v));
    for (const f of patch.f ?? filters.map((x) => x.join(":"))) u.append("f", f);
    const qs = u.toString();
    return `/metrics/${metric.key}${qs ? `?${qs}` : ""}`;
  };

  const win = windowOf(state.period, Number(state.o) || 0, state.grain);
  const [res, values, settings] = await Promise.all([
    run(user, { metric, win, breakdown: state.by, filters, cumulative: !!state.cum, compare: !!state.cmp }),
    dimValues(user, metric), loadSettings(),
  ]);
  const target = settings.targets?.[metric.key];
  const month = target ? await run(user, { metric, win: monthWindow(0) }) : null;
  const series = res.series.map((s, i) => ({ ...s, color: PALETTE[i % PALETTE.length] }));
  const chartSeries = res.compare ? [...series, { ...res.compare, color: "#f0a27f", dashed: true }] : series;
  const d = delta(res.total, res.prevTotal, metric.unit);
  const by = state.by && metric.dims.includes(state.by) ? state.by : undefined;

  return (
    <>
      <TopBar title={metric.name} back={{ href: "/metrics", label: "Metrics" }}>
        <Link href={`/reports`} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-[450] text-ash-900 transition-colors hover:bg-fill"><BarChart3 aria-hidden className="size-4" />Open report</Link>
      </TopBar>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <h1 className="text-[22px] font-[520] leading-7 tracking-[-0.01em]">{metric.name}</h1>
          <div className="text-lg text-ash-500">{win.title}</div>

          <div className="mt-5 flex items-end gap-3">
            <div className="text-[34px] font-[420] leading-none tracking-[-0.01em] tabular-nums">{fmtValue(res.total, metric.unit)}</div>
            {d && <div className="pb-1 text-sm text-ash-500"><span className={cx("font-[450]", d.up ? "text-[#386338]" : "text-[#bd1823]")}>{d.up ? "↑" : "↓"} {d.text}</span> vs previous period ({fmtValue(res.prevTotal, metric.unit)})</div>}
          </div>

          {target && month && (
            <Link href="/targets" className="mt-3 flex max-w-md items-center gap-3 rounded-lg px-1 py-1 text-sm transition-colors hover:bg-ash-50">
              <span className="shrink-0 text-ash-500">{monthWindow(0).title}</span>
              <Progress value={(month.total ?? 0) / target} />
              <span className="shrink-0 tabular-nums"><span className="font-[450]">{fmtValue(month.total, metric.unit)}</span><span className="text-ash-500"> of {fmtValue(target, metric.unit)} target</span></span>
            </Link>
          )}

          <section className="mt-5 rounded-xl border border-line p-4">
            {(series.length > 1 || res.compare) && <div className="mb-3"><Legend series={chartSeries} /></div>}
            {state.view === "table" ? (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 border-b border-line bg-white text-left text-ash-500 [&_th]:font-[450]"><tr><th className="py-2 pr-3">Period</th>{chartSeries.map((s) => <th key={s.name} className="py-2 pr-3 text-right">{s.name}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line">{res.labels.map((l, i) => <tr key={i} className="hover:bg-ash-50"><td className="py-2 pr-3 text-ash-600">{l}</td>{chartSeries.map((s) => <td key={s.name} className="py-2 pr-3 text-right tabular-nums">{fmtValue(s.values[i], metric.unit)}</td>)}</tr>)}</tbody>
                </table>
              </div>
            ) : <Chart labels={res.labels} series={chartSeries} unit={metric.unit} type={state.view === "bar" ? "bar" : "line"} height={300} />}
          </section>

          {/* Steep's bottom bar: time range segments and a period stepper. */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex gap-0.5 rounded-lg bg-ash-100 p-0.5 text-sm">
              {PERIODS.map((p) => <Link key={p.key} href={href({ period: p.key, o: "0", grain: undefined })} scroll={false} aria-current={p.key === win.period ? "true" : undefined} className={cx("flex h-7 items-center rounded-md px-2.5 transition-colors", p.key === win.period ? "bg-white font-[450] text-ash-900 shadow-elevated" : "text-ash-500 hover:text-ash-900")}>{p.label}</Link>)}
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex h-8 items-center rounded-full border border-line bg-white text-sm shadow-control">
                <Link href={href({ o: String((Number(state.o) || 0) + 1) })} scroll={false} aria-label="Previous period" className="flex h-full items-center rounded-l-full px-2 text-ash-600 hover:bg-ash-50"><ChevronLeft aria-hidden className="size-4" /></Link>
                <span className="min-w-36 border-x border-line px-3 text-center font-[450]">{win.title}</span>
                {win.offset > 0 ? <Link href={href({ o: String(win.offset - 1) })} scroll={false} aria-label="Next period" className="flex h-full items-center rounded-r-full px-2 text-ash-600 hover:bg-ash-50"><ChevronRight aria-hidden className="size-4" /></Link>
                  : <span aria-hidden className="flex h-full items-center px-2 text-ash-300"><ChevronRight className="size-4" /></span>}
              </div>
              <Picker label="Time grain" search={false} radio trigger={<span className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-[450] shadow-control hover:bg-ash-50">By {win.grain}</span>}
                groups={[{ label: "Group by", items: GRAINS.map((g) => ({ href: href({ grain: g.key }), label: g.label, active: g.key === win.grain })) }]} />
            </div>
          </div>

          {by && (
            <section className="mt-6">
              <h2 className="mb-2 text-base font-[520]">By {DIMS[by].toLowerCase()}</h2>
              <table className="w-full text-sm">
                <thead className="border-b border-line text-left text-ash-500 [&_th]:font-[450]"><tr><th className="py-2 pr-3">{DIMS[by]}</th><th className="py-2 pr-3 text-right">{metric.name}</th><th className="w-1/3 py-2" /></tr></thead>
                <tbody className="divide-y divide-line">
                  {series.map((s) => {
                    const share = metric.unit === "percent" ? (s.total ?? 0) : res.total ? (s.total ?? 0) / res.total : 0;
                    return (
                      <tr key={s.name} className="hover:bg-ash-50">
                        <td className="py-2 pr-3"><span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.name}</span></td>
                        <td className="py-2 pr-3 text-right tabular-nums">{fmtValue(s.total, metric.unit)}</td>
                        <td className="py-2"><div className="h-1.5 rounded-full bg-ash-100"><div className="h-1.5 rounded-full" style={{ width: `${Math.round(Math.min(1, share) * 100)}%`, background: s.color }} /></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}
        </div>

        {/* Steep's inspector: Explore / About, chart type, and breakdown/filter/compare rows. */}
        <aside className="xl:-my-6 xl:border-l xl:border-line xl:pl-4 xl:pt-0">
          <div className="sticky top-[51px]">
            <div className="flex h-10 items-center gap-4 text-sm font-[450]">
              {[["explore", "Explore"], ["about", "About"]].map(([k, l]) => <Link key={k} href={href({ tab: k })} scroll={false} aria-current={state.tab === k ? "page" : undefined} className={state.tab === k ? "text-ash-900" : "text-ash-500 hover:text-ash-900"}>{l}</Link>)}
            </div>
            {state.tab === "about" ? (
              <div className="space-y-4 py-3 text-sm">
                <p className="text-ash-700">{metric.description}</p>
                <dl className="divide-y divide-line">
                  {[["Category", metric.category], ["Unit", metric.unit === "money" ? "US dollars" : metric.unit === "percent" ? "Percent" : "Count"], ["Dimensions", metric.dims.map((x) => DIMS[x]).join(", ") || "None"], ["Source", "Live from Salesforce"]].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-ash-500">{k}</dt><dd className="text-right">{v}</dd></div>
                  ))}
                </dl>
              </div>
            ) : (
              <>
                <div className="my-2 grid grid-cols-3 gap-0.5 rounded-lg bg-ash-100 p-0.5">
                  {[["line", LineChart, "Line chart"], ["bar", BarChart3, "Bar chart"], ["table", Table2, "Table"]].map(([k, Icon, l]) => {
                    const I = Icon as typeof LineChart;
                    return <Link key={k as string} href={href({ view: k as string })} scroll={false} aria-label={l as string} title={l as string} aria-current={state.view === k ? "true" : undefined} className={cx("flex h-8 items-center justify-center rounded-md transition-colors", state.view === k ? "bg-white text-ash-900 shadow-elevated" : "text-ash-500 hover:text-ash-900")}><I aria-hidden className="size-4" /></Link>;
                  })}
                </div>
                <div className="divide-y divide-line">
                  <Row icon={<Shapes />} label="Breakdown" action={metric.dims.length ? (
                    <Picker label="Break down by" placeholder="Search" trigger={<AddBtn />} groups={[{ label: metric.name, items: metric.dims.map((x) => ({ href: href({ by: x }), label: DIMS[x], active: by === x })) }]} />) : <span className="text-xs text-ash-400">None</span>}>
                    {by && <Chip href={href({ by: undefined })}>{DIMS[by]}</Chip>}
                  </Row>
                  <Row icon={<Filter />} label="Filter" action={metric.dims.length ? (
                    <Picker label="Filter" placeholder="Search filters" radio trigger={<AddBtn />}
                      groups={metric.dims.map((x) => ({ label: DIMS[x], items: values[x].map((v) => ({ href: href({ f: [...filters.filter(([fd]) => fd !== x).map((f) => f.join(":")), `${x}:${v}`] }), label: v, active: filters.some(([fd, fv]) => fd === x && fv === v) })) }))} />) : <span className="text-xs text-ash-400">None</span>}>
                    {filters.map(([fd, fv]) => <Chip key={fd} href={href({ f: filters.filter(([x]) => x !== fd).map((f) => f.join(":")) })}>{DIMS[fd]}: {fv}</Chip>)}
                  </Row>
                  <Row icon={<GitCompareArrows />} label="Compare" action={<Toggle on={!!state.cmp} href={href({ cmp: state.cmp ? undefined : "1" })} label="Compare with the previous period" />}>
                    {state.cmp && <div className="text-xs text-ash-500">Previous period, dashed</div>}
                  </Row>
                  <Row icon={<SlidersHorizontal />} label="Cumulative" action={<Toggle on={!!state.cum} href={href({ cum: state.cum ? undefined : "1" })} label="Show a running total" />} />
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

function Row({ icon, label, action, children }: { icon: React.ReactNode; label: string; action: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="py-2.5">
      <div className="flex h-8 items-center justify-between gap-2">
        <span className="flex items-center gap-2.5 text-sm [&>svg]:size-4 [&>svg]:text-ash-500">{icon}{label}</span>
        {action}
      </div>
      {children && <div className="mt-1 flex flex-wrap gap-1.5 pl-[26px]">{children}</div>}
    </div>
  );
}

const AddBtn = () => <span className="flex size-7 cursor-pointer items-center justify-center rounded-md text-ash-600 transition-colors hover:bg-fill hover:text-ash-900"><Plus aria-hidden className="size-4" /></span>;

function Chip({ href, children }: { href: string; children: React.ReactNode }) {
  return <span className="inline-flex h-6 items-center gap-1 rounded-[6px] bg-tint pl-2 pr-1 text-xs font-[450] text-ink-700">{children}<Link href={href} scroll={false} aria-label="Remove" className="flex size-4 items-center justify-center rounded text-ink-700/70 hover:bg-ink-200 hover:text-ink-800"><X aria-hidden className="size-3" /></Link></span>;
}

function Toggle({ on, href, label }: { on: boolean; href: string; label: string }) {
  return (
    <Link href={href} scroll={false} role="switch" aria-checked={on} aria-label={label} className={cx("relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors", on ? "bg-ink-500" : "bg-ash-300")}>
      <span className={cx("absolute size-3.5 rounded-full bg-white shadow-[0_1px_3px_#0003] transition-transform", on ? "translate-x-[14px]" : "translate-x-[2px]")} />
    </Link>
  );
}
