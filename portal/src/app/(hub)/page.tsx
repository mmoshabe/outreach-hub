import Link from "next/link";
import { brands, holder, parseSignals } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { claimBrand, runWorkflow } from "@/lib/actions";
import { Badge, Notice, PageHead, Score, SIGNAL_LABELS, Tabs } from "@/components/ui";
import { Submit } from "@/components/submit";

type SP = Promise<{ view?: string; notice?: string; ok?: string }>;

export default async function Brands({ searchParams }: { searchParams: SP }) {
  const user = await requireUser();
  const { view = "all", notice, ok } = await searchParams;
  const all = await brands();
  const shown = all.filter((b) => {
    const h = holder(b);
    if (view === "free") return !h && !b.Prospect_Conflict__c;
    if (view === "mine") return user.rep ? h === user.rep : !!h;
    return true;
  });
  const from = `/?view=${view}`;
  return (
    <>
      <PageHead title="Brands" sub="One shared list, scored on the team's criteria. Every signal links to its source.">
        {user.role === "manager" && (
          <form action={runWorkflow}>
            <input type="hidden" name="workflow" value="discover" /><input type="hidden" name="from" value={from} />
            <Submit variant="secondary" pendingText="Starting…">Find new brands</Submit>
          </form>
        )}
      </PageHead>
      <Notice text={notice} ok={ok} />
      <Tabs active={view} items={[
        { key: "all", href: "/?view=all", label: `All (${all.length})` },
        { key: "free", href: "/?view=free", label: "Free to claim" },
        { key: "mine", href: "/?view=mine", label: user.role === "rep" ? "Mine" : "Claimed" },
      ]} />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-3">Score</th><th className="px-4 py-3">Brand</th><th className="px-4 py-3">Signals</th><th className="px-4 py-3">Contacts</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((b) => {
              const h = holder(b), signals = parseSignals(b.Prospect_Signals__c);
              return (
                <tr key={b.Id} className="align-middle hover:bg-slate-50/60">
                  <td className="px-4 py-3"><Score value={b.Prospect_Score__c} /></td>
                  <td className="px-4 py-3">
                    <Link href={`/brands/${b.Id}`} className="font-medium text-slate-900 hover:text-indigo-700">{b.Name}</Link>
                    <div className="max-w-56 truncate text-xs text-slate-500">{b.Website_Domain__c} · {b.Industry}</div>
                  </td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{[...new Set(signals.map((s) => s.signal))].map((s) => <Badge key={s} tone="violet">{SIGNAL_LABELS[s] ?? s}</Badge>)}</div></td>
                  <td className="px-4 py-3 text-slate-600">{b.Contacts?.totalSize ?? 0}</td>
                  <td className="px-4 py-3">
                    {b.Prospect_Conflict__c ? <Badge tone="red">Partner conflict</Badge> : h ? <Badge tone={h === user.rep ? "green" : "blue"}>{h === user.rep ? "You" : h}</Badge> : <Badge>Free</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {user.role === "rep" && h !== user.rep && !b.Prospect_Conflict__c ? (
                      <form action={claimBrand}>
                        <input type="hidden" name="id" value={b.Id} /><input type="hidden" name="from" value={from} />
                        <Submit pendingText="Claiming…">Claim</Submit>
                      </form>
                    ) : <Link href={`/brands/${b.Id}`} className="text-sm text-indigo-600 hover:underline">Open</Link>}
                  </td>
                </tr>
              );
            })}
            {!shown.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Nothing here yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
