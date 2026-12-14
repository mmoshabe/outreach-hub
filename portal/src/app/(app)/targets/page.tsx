import Link from "next/link";
import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/settings";
import { saveSlaAction, saveTargetsAction } from "@/lib/actions";
import { emptySla, slaRate, slaReport } from "@/lib/sla";
import { DataTable } from "@/components/data-table";
import { fmtValue, METRICS, monthElapsed, monthWindow, run } from "@/lib/metrics";
import { Submit } from "@/components/client";
import { Gauge, Progress } from "@/components/gauge";
import { Badge, Empty, Hidden, inputCls, Notice, PageHead, PersonLink } from "@/components/ui";
import { listReps } from "@/lib/session";

export default async function Targets({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const settings = await loadSettings();
  const targets = settings.targets ?? {};
  const month = monthWindow(0);
  const elapsed = monthElapsed();
  const [rows, sla, reps] = await Promise.all([Promise.all(METRICS.map(async (m) => ({ m, now: (await run(user, { metric: m, win: month })).total }))), slaReport(), listReps()]);
  const pc = (v: number | null) => (v == null ? null : Math.round(v * 100));
  const tone = (v: number | null) => (v == null ? "grey" : v >= 90 ? "green" : v >= 70 ? "amber" : "red") as "grey" | "green" | "amber" | "red";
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

      <section id="sla" className="mt-10 scroll-mt-6">
        <h2 className="text-lg font-[520]">Service levels (SLA)</h2>
        <p className="mb-4 mt-1 text-sm text-ash-500">How fast the team acts on what the automations hand them, per rep, over the last 90 days. A reply is on time when its follow-up task is done within the limit; a draft is on time when it is sent within the limit. Click a rep for the details.</p>
        <DataTable label="Service levels by rep" search={false} initialSort={{ col: 1, dir: "asc" }}
          columns={[{ label: "Rep" }, { label: `Replies followed up ≤ ${sla.cfg.reply_hours} h`, align: "right" }, { label: "Late replies", align: "right" }, { label: `Drafts sent ≤ ${sla.cfg.draft_days} days`, align: "right" }, { label: "Late drafts", align: "right" }, { label: "Overdue tasks", align: "right" }]}
          rows={reps.map((rep) => {
            const x = sla.byRep.get(rep) ?? emptySla(), r = pc(slaRate(x.replies)), d = pc(slaRate(x.drafts));
            return { id: rep, href: `/people/${encodeURIComponent(rep)}`, values: [rep, r, x.replies.late, d, x.drafts.late, x.overdue.length],
              cells: [<PersonLink key="n" name={rep} className="font-[450]" />, <Badge key="r" tone={tone(r)}>{r == null ? "No data" : `${r}%`}</Badge>, x.replies.late,
                <Badge key="d" tone={tone(d)}>{d == null ? "No data" : `${d}%`}</Badge>, x.drafts.late, x.overdue.length ? <Badge key="o" tone="red">{x.overdue.length}</Badge> : 0] };
          })} />
        {manager && (
          <form action={saveSlaAction} className="mt-4 flex flex-wrap items-end gap-3">
            <Hidden values={{ from: "/targets#sla" }} />
            <label className="text-sm"><span className="mb-1 block text-ash-600">Follow up on a reply within (hours)</span><input name="reply_hours" type="number" min={1} max={168} defaultValue={sla.cfg.reply_hours} className={`${inputCls} w-28`} /></label>
            <label className="text-sm"><span className="mb-1 block text-ash-600">Send a draft within (days)</span><input name="draft_days" type="number" min={1} max={30} defaultValue={sla.cfg.draft_days} className={`${inputCls} w-28`} /></label>
            <Submit>Save service levels</Submit>
          </form>
        )}
      </section>
    </>
  );
}
