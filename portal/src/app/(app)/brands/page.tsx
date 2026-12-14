import Link from "next/link";
import { Plus } from "lucide-react";
import { listBrands } from "@/lib/data";
import { listUsers, requireUser } from "@/lib/session";
import { parseSignals } from "@/lib/rules";
import { loadSettings } from "@/lib/settings";
import { Badge, fmtDate, PersonLink, Input, LinkButton, Notice, PageHead, Pager, Score, Select, signalShort, bandCls, bandSearchCls, bandSelectCls, PersonOrBot } from "@/components/ui";
import { Submit } from "@/components/client";
import { DataTable } from "@/components/data-table";

type SP = { q?: string; owner?: string; status?: string; min?: string; signal?: string; sort?: string; page?: string; notice?: string; ok?: string };

export default async function Brands({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const USERS = await listUsers();
  const sp = await searchParams;
  const [res, settings] = await Promise.all([listBrands({ ...sp, page: Number(sp.page) || 1 }, user), loadSettings()]);
  const qs = (over: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, notice: undefined, ok: undefined, ...over }).filter(([, v]) => v) as [string, string][]);
    return `/brands?${p}`;
  };
  return (
    <>
      <PageHead title="Brands" sub="The team's one shared prospect list, scored on the shared criteria. Every signal links to its source.">
        <LinkButton href="/brands/new" variant="primary"><Plus size={16} />Add brand</LinkButton>
      </PageHead>
      <Notice text={sp.notice} ok={sp.ok} />
      <form className={bandCls}>
        <Select className={bandSelectCls} name="owner" defaultValue={sp.owner ?? "all"} options={[{ value: "all", label: "Anyone" }, { value: "free", label: "Not approached yet" },
          ...(user.rep ? [{ value: "mine", label: "I'm approaching" }] : []), { value: "claimed", label: "Being approached" },
          ...USERS.filter((u) => u.rep && u.rep !== user.rep).map((u) => ({ value: u.rep!, label: `${u.rep} is approaching` }))]} />
        <Select className={bandSelectCls} name="signal" defaultValue={sp.signal ?? ""} placeholder="Any signal" options={Object.keys(settings.signals).map((k) => ({ value: k, label: signalShort(k) }))} />
        <Select className={bandSelectCls} name="min" defaultValue={sp.min ?? ""} placeholder="Any score" options={[3, 5, 7, 9].map((n) => ({ value: String(n), label: `Score ${n}+` }))} />
        <Select className={bandSelectCls} name="sort" defaultValue={sp.sort ?? "score"} options={[{ value: "score", label: "Highest score" }, { value: "recent", label: "Newest" }, { value: "outreach", label: "Recent outreach" }, { value: "name", label: "Name" }]} />
        <Input type="search" className={bandSearchCls} name="q" defaultValue={sp.q} placeholder="Search name, website or industry" />
        <div className="flex gap-2"><Submit variant="secondary" pendingText="…">Filter</Submit>{Object.keys(sp).some((k) => !["notice", "ok", "page"].includes(k)) && <Link href="/brands" className="self-center text-sm text-ash-500 hover:text-ash-800">Clear</Link>}</div>
        <label className="flex basis-full items-center gap-2 px-2.5 pt-1 text-xs text-ash-500"><input type="checkbox" name="status" value="not_a_fit" defaultChecked={sp.status === "not_a_fit"} className="accent-ash-900" />Show only brands marked &quot;not a fit&quot;</label>
      </form>
      <div className="mb-2 text-sm text-ash-500">{res.total} brand{res.total === 1 ? "" : "s"}{res.pages > 1 ? ` · page ${res.page} of ${res.pages} (click a column to sort this page; the filters above search them all)` : ""}</div>
      <DataTable label="Brands" search={false} empty={<>No brands match. <Link href="/brands/new" className="text-ink-600 hover:underline">Add one</Link> or clear the filters.</>}
        columns={[{ label: "Score" }, { label: "Brand" }, { label: "Why now", sort: false }, { label: "People", align: "right" }, { label: "Approached by", filter: true, name: "Approached by" }, { label: "Last outreach" }, { label: "Added" }, { label: "Added by", filter: true }]}
        rows={res.rows.map((b) => {
          const who = res.deals[b.Id] ?? [], sig = [...new Set(parseSignals(b.Prospect_Signals__c).map((s) => s.signal))];
          return { id: b.Id, href: `/brands/${b.Id}`, muted: b.Research_Status__c === "Not a Fit",
            values: [b.Prospect_Score__c ?? null, b.Name, sig.join(" "), b.Contacts?.totalSize ?? 0, who.length ? [...new Set(who.map((w) => w.rep))].join(", ") : "Nobody yet", b.Last_Outreach__c, b.CreatedDate, b.Added_By__c ?? "Not recorded"],
            cells: [
              <Score key="s" value={b.Prospect_Score__c} />,
              <div key="n"><Link href={`/brands/${b.Id}`} className="font-[450] text-ash-900 hover:text-ink-700">{b.Name}</Link><div className="max-w-60 truncate text-xs text-ash-500">{[b.Website_Domain__c, b.Industry].filter(Boolean).join(" · ")}</div></div>,
              <div key="w" className="flex max-w-72 flex-wrap gap-1">{sig.map((x) => <Badge key={x} tone="violet">{signalShort(x)}</Badge>)}</div>,
              <span key="p" className="text-ash-600">{b.Contacts?.totalSize ?? 0}</span>,
              <div key="a" className="flex max-w-64 flex-wrap gap-1">{who.length ? who.map((w, i) => <Badge key={i} tone={w.rep === user.rep ? "green" : "blue"}><PersonLink name={w.rep} className="!text-inherit">{w.rep === user.rep ? "You" : w.rep}</PersonLink> · {w.client}</Badge>) : <Badge>Nobody yet</Badge>}{b.Research_Status__c === "Not a Fit" && <Badge tone="grey">Not a fit</Badge>}</div>,
              <span key="l" className="whitespace-nowrap text-ash-500">{fmtDate(b.Last_Outreach__c)}</span>,
              <span key="c" className="whitespace-nowrap text-ash-500">{fmtDate(b.CreatedDate)}</span>,
              b.Added_By__c ? <span key="by" className="text-xs"><PersonOrBot name={b.Added_By__c} /></span> : <span key="by" className="text-xs text-ash-400">–</span>,
            ] };
        })} />
      <Pager page={res.page} pages={res.pages} href={(p) => qs({ page: String(p) })} />
    </>
  );
}
