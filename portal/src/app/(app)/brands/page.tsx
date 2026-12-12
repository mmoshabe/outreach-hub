import Link from "next/link";
import { Plus } from "lucide-react";
import { listBrands } from "@/lib/data";
import { requireUser, USERS } from "@/lib/session";
import { holder, parseSignals } from "@/lib/rules";
import { loadSettings } from "@/lib/settings";
import { claimAction } from "@/lib/actions";
import { Badge, fmtDate, Hidden, Input, LinkButton, Notice, PageHead, Pager, Score, Select, signalShort } from "@/components/ui";
import { Submit } from "@/components/client";

type SP = { q?: string; owner?: string; status?: string; min?: string; signal?: string; sort?: string; page?: string; notice?: string; ok?: string };

export default async function Brands({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [res, settings] = await Promise.all([listBrands({ ...sp, page: Number(sp.page) || 1 }, user), loadSettings()]);
  const qs = (over: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, notice: undefined, ok: undefined, ...over }).filter(([, v]) => v) as [string, string][]);
    return `/brands?${p}`;
  };
  const from = qs({});
  return (
    <>
      <PageHead title="Brands" sub="The team's one shared prospect list, scored on the shared criteria. Every signal links to its source.">
        <LinkButton href="/brands/new" variant="primary"><Plus size={16} />Add brand</LinkButton>
      </PageHead>
      <Notice text={sp.notice} ok={sp.ok} />
      <form className="mb-4 grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
        <Input name="q" defaultValue={sp.q} placeholder="Search name, website or industry" />
        <Select name="owner" defaultValue={sp.owner ?? "all"} options={[{ value: "all", label: "Any owner" }, { value: "free", label: "Free to claim" },
          ...(user.rep ? [{ value: "mine", label: "Mine" }] : []), { value: "claimed", label: "Claimed by anyone" },
          ...USERS.filter((u) => u.rep && u.rep !== user.rep).map((u) => ({ value: u.rep!, label: `Owned by ${u.rep}` })), { value: "conflict", label: "Partner conflict" }]} />
        <Select name="signal" defaultValue={sp.signal ?? ""} placeholder="Any signal" options={Object.keys(settings.signals).map((k) => ({ value: k, label: signalShort(k) }))} />
        <Select name="min" defaultValue={sp.min ?? ""} placeholder="Any score" options={[3, 5, 7, 9].map((n) => ({ value: String(n), label: `Score ${n}+` }))} />
        <Select name="sort" defaultValue={sp.sort ?? "score"} options={[{ value: "score", label: "Highest score" }, { value: "recent", label: "Newest" }, { value: "outreach", label: "Recent outreach" }, { value: "name", label: "Name" }]} />
        <div className="flex gap-2"><Submit variant="secondary" pendingText="…">Filter</Submit>{Object.keys(sp).some((k) => !["notice", "ok", "page"].includes(k)) && <Link href="/brands" className="self-center text-sm text-slate-500 hover:text-slate-800">Clear</Link>}</div>
        <label className="flex items-center gap-2 text-xs text-slate-500 md:col-span-6"><input type="checkbox" name="status" value="not_a_fit" defaultChecked={sp.status === "not_a_fit"} className="accent-indigo-600" />Show only brands marked &quot;not a fit&quot;</label>
      </form>
      <div className="mb-2 text-sm text-slate-500">{res.total} brand{res.total === 1 ? "" : "s"}</div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-3">Score</th><th className="px-4 py-3">Brand</th><th className="px-4 py-3">Why now</th><th className="px-4 py-3">People</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Last outreach</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {res.rows.map((b) => {
              const h = holder(b), sig = [...new Set(parseSignals(b.Prospect_Signals__c).map((s) => s.signal))];
              return (
                <tr key={b.Id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3"><Score value={b.Prospect_Score__c} /></td>
                  <td className="px-4 py-3"><Link href={`/brands/${b.Id}`} className="font-medium text-slate-900 hover:text-indigo-700">{b.Name}</Link><div className="max-w-60 truncate text-xs text-slate-500">{[b.Website_Domain__c, b.Industry].filter(Boolean).join(" · ")}</div></td>
                  <td className="px-4 py-3"><div className="flex max-w-72 flex-wrap gap-1">{sig.map((s) => <Badge key={s} tone="violet">{signalShort(s)}</Badge>)}</div></td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">{b.Contacts?.totalSize ?? 0}</td>
                  <td className="px-4 py-3">{b.Prospect_Conflict__c ? <Badge tone="red" title={b.Prospect_Conflict__c}>Conflict</Badge> : h ? <Badge tone={h === user.rep ? "green" : "blue"}>{h === user.rep ? "You" : h}</Badge> : <Badge>Free</Badge>}{b.Research_Status__c === "Not a Fit" && <span className="ml-1"><Badge tone="grey">Not a fit</Badge></span>}</td>
                  <td className="px-4 py-3 text-slate-500">{fmtDate(b.Last_Outreach__c)}</td>
                  <td className="px-4 py-3 text-right">{user.rep && h !== user.rep && !b.Prospect_Conflict__c
                    ? <form action={claimAction}><Hidden values={{ id: b.Id, from }} /><Submit pendingText="Claiming…">Claim</Submit></form>
                    : <Link href={`/brands/${b.Id}`} className="text-indigo-600 hover:underline">Open</Link>}</td>
                </tr>
              );
            })}
            {!res.rows.length && <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No brands match. <Link href="/brands/new" className="text-indigo-600 hover:underline">Add one</Link> or clear the filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={res.page} pages={res.pages} href={(p) => qs({ page: String(p) })} />
    </>
  );
}
