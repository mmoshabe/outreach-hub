import Link from "next/link";
import { ChevronsUpDown, Search } from "lucide-react";
import { requireUser } from "@/lib/session";
import { CATEGORIES, delta, fmtValue, METRICS, run, windowOf } from "@/lib/metrics";
import { Spark } from "@/components/chart";
import { Picker } from "@/components/picker";
import { bandCls, cx, Empty, PageHead } from "@/components/ui";

export default async function MetricsCatalog({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const t = (sp.q ?? "").trim().toLowerCase();
  const list = METRICS.filter((m) => (!sp.cat || m.category === sp.cat) && (!t || `${m.name} ${m.description}`.toLowerCase().includes(t)));
  const win = windowOf("1m");
  const results = await Promise.all(list.map((m) => run(user, { metric: m, win })));
  const href = (cat?: string) => `/metrics${cat || sp.q ? `?${new URLSearchParams({ ...(cat ? { cat } : {}), ...(sp.q ? { q: sp.q } : {}) })}` : ""}`;

  return (
    <>
      <PageHead title="Metrics" sub="Outreach measured the same way for everyone, live from Salesforce. Open a metric to break it down, filter it or compare periods." />
      <form className={bandCls} action="/metrics">
        {sp.cat && <input type="hidden" name="cat" value={sp.cat} />}
        <Picker label="Categories" search={false} align="left" trigger={<span className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-[450] transition-colors hover:bg-fill">{sp.cat ?? "Categories"}<ChevronsUpDown aria-hidden className="size-3.5 text-ash-500" /></span>}
          groups={[{ items: [{ href: href(), label: "All categories", active: !sp.cat }, ...CATEGORIES.map((c) => ({ href: href(c), label: c, active: sp.cat === c }))] }]} />
        <label className="relative md:ml-auto">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ash-400" />
          <input name="q" type="search" defaultValue={sp.q} placeholder="Search" aria-label="Search metrics" className="h-8 w-full rounded-lg border border-line bg-white pl-8 pr-2.5 text-sm shadow-control placeholder:text-ash-400 focus:border-ink-500 focus:shadow-focus focus:outline-none md:w-60" />
        </label>
      </form>
      {list.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-ash-500 [&_th]:font-[450]">
              <tr><th className="py-2 pr-4">Metric name</th><th className="py-2 pr-4">Category</th><th className="py-2 pr-4 text-right">Last 30 days</th><th className="py-2 pr-4">Change</th><th className="py-2">Trend</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((m, i) => {
                const r = results[i], d = delta(r.total, r.prevTotal, m.unit);
                return (
                  <tr key={m.key} className="group relative transition-colors hover:bg-ash-50">
                    <td className="py-3 pr-4">
                      <Link href={`/metrics/${m.key}`} className="font-[520] text-ash-900 after:absolute after:inset-0">{m.name}</Link>
                      <div className="mt-0.5 line-clamp-2 max-w-xl text-ash-500">{m.description}</div>
                    </td>
                    <td className="py-3 pr-4"><span className="inline-flex h-6 items-center rounded-[6px] border border-line px-2 text-xs text-ash-600">{m.category}</span></td>
                    <td className="py-3 pr-4 text-right text-base tabular-nums">{fmtValue(r.total, m.unit)}</td>
                    <td className={cx("py-3 pr-4 text-xs font-[450] whitespace-nowrap", !d ? "text-ash-400" : d.up ? "text-[#386338]" : "text-[#bd1823]")}>{d ? `${d.up ? "↑" : "↓"} ${d.text}` : "–"}</td>
                    <td className="py-3"><Spark values={r.series[0].values} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <Empty>No metric matches. <Link href="/metrics" className="text-ink-600 hover:underline">Show all</Link></Empty>}
    </>
  );
}
