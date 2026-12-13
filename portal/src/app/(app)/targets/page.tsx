import Link from "next/link";
import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/settings";
import { saveTargetsAction } from "@/lib/actions";
import { fmtValue, METRICS, monthElapsed, monthWindow, run } from "@/lib/metrics";
import { Submit } from "@/components/client";
import { Gauge, Progress } from "@/components/gauge";
import { Empty, Hidden, inputCls, Notice, PageHead } from "@/components/ui";

export default async function Targets({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const settings = await loadSettings();
  const targets = settings.targets ?? {};
  const month = monthWindow(0);
  const elapsed = monthElapsed();
  const rows = await Promise.all(METRICS.map(async (m) => ({ m, now: (await run(user, { metric: m, win: month })).total })));
  const manager = user.role === "manager";
  const set = rows.filter((r) => targets[r.m.key]);

  return (
    <>
      <PageHead title="Targets" sub={`Monthly goals for the team, checked against live numbers. ${month.title}: ${Math.round(elapsed * 100)}% of the month has passed.`} />
      <Notice text={sp.notice} ok={sp.ok} />
      {set.length ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {set.map(({ m, now }) => {
            const p = (now ?? 0) / targets[m.key];
            return (
              <Link key={m.key} href={`/metrics/${m.key}?period=1m`} className="flex flex-col items-center rounded-xl border border-line px-4 py-4 text-center transition-colors hover:bg-ash-50">
                <div className="text-base font-[450]">{m.name}</div>
                <div className="mb-3 text-sm text-ash-500">{month.title} vs target</div>
                <Gauge value={p} label={`of ${fmtValue(targets[m.key], m.unit)}`} />
                <div className="mt-3 text-sm text-ash-600"><span className="font-[450] text-ash-900">{fmtValue(now, m.unit)}</span> so far · {p >= 1 ? "target reached" : p >= elapsed ? "on track" : "behind pace"}</div>
              </Link>
            );
          })}
        </div>
      ) : <div className="mb-6"><Empty>No targets yet.{manager ? " Set a monthly number for any metric below." : " A manager can set them."}</Empty></div>}

      <form action={saveTargetsAction}>
        <Hidden values={{ from: "/targets" }} />
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-ash-500 [&_th]:font-[450]"><tr><th className="py-2 pr-4">Metric</th><th className="py-2 pr-4 text-right">{month.title} so far</th><th className="w-40 py-2 pr-4">Monthly target</th><th className="w-56 py-2">Progress</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ m, now }) => {
              const t = targets[m.key];
              return (
                <tr key={m.key} className="hover:bg-ash-50">
                  <td className="py-2.5 pr-4"><Link href={`/metrics/${m.key}`} className="font-[450] hover:text-ink-700">{m.name}</Link><div className="text-xs text-ash-500">{m.category}</div></td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{fmtValue(now, m.unit)}</td>
                  <td className="py-2.5 pr-4">
                    {manager ? <label className="relative block"><input name={`t_${m.key}`} inputMode="decimal" defaultValue={t ? (m.unit === "percent" ? Math.round(t * 100) : t) : ""} placeholder="No target" aria-label={`${m.name} monthly target`} className={`${inputCls} ${m.unit === "money" ? "pl-6" : ""} ${m.unit === "percent" ? "pr-7" : ""}`} />
                      {m.unit === "money" && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ash-400">$</span>}
                      {m.unit === "percent" && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ash-400">%</span>}</label>
                      : <span className="text-ash-600">{t ? fmtValue(t, m.unit) : "–"}</span>}
                  </td>
                  <td className="py-2.5">{t ? <div className="flex items-center gap-2"><Progress value={(now ?? 0) / t} /><span className="w-10 text-right text-xs tabular-nums text-ash-500">{Math.round(((now ?? 0) / t) * 100)}%</span></div> : <span className="text-xs text-ash-400">–</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {manager && <div className="mt-4 flex items-center gap-3"><Submit>Save targets</Submit><span className="text-sm text-ash-500">Leave a box empty for no target. Saved to the team&apos;s settings in Salesforce.</span></div>}
      </form>
    </>
  );
}
