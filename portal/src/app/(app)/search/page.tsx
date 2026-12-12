import Link from "next/link";
import { requireUser } from "@/lib/session";
import { search } from "@/lib/salesforce";
import { Badge, Card, Empty, PageHead } from "@/components/ui";

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const { q = "" } = await searchParams;
  const rows = await search(q);
  const group = (type: string) => rows.filter((r) => r.attributes.type === type);
  const acc = (r: Record<string, unknown>) => (r.Account as { Name?: string } | null)?.Name;
  const sections = [
    { type: "Account", title: "Brands", href: (id: string) => `/brands/${id}`, sub: (r: Record<string, unknown>) => [r.Website_Domain__c, r.Industry, r.Sales_Rep__c && `owner ${r.Sales_Rep__c}`].filter(Boolean).join(" · ") },
    { type: "Contact", title: "People", href: (id: string) => `/contacts/${id}`, sub: (r: Record<string, unknown>) => [r.Title, acc(r), r.Email].filter(Boolean).join(" · ") },
    { type: "Opportunity", title: "Deals", href: (id: string) => `/deals/${id}`, sub: (r: Record<string, unknown>) => [acc(r), r.StageName].filter(Boolean).join(" · ") },
  ];
  return (
    <>
      <PageHead title={`Search: ${q}`} sub={`${rows.length} result${rows.length === 1 ? "" : "s"}`} />
      {rows.length ? <div className="grid gap-6 lg:grid-cols-3">{sections.map((s) => (
        <Card key={s.type} title={<span>{s.title} <Badge>{group(s.type).length}</Badge></span>} pad={false}>
          {group(s.type).length ? <ul className="divide-y divide-slate-100">{group(s.type).map((r) => (
            <li key={r.Id} className="px-5 py-3"><Link href={s.href(r.Id)} className="font-medium hover:text-indigo-700">{r.Name}</Link><div className="text-xs text-slate-500">{s.sub(r)}</div></li>))}</ul>
            : <div className="p-5 text-sm text-slate-400">None</div>}
        </Card>))}</div> : <Empty>Nothing found for &quot;{q}&quot;. Try part of a name, an email or a website.</Empty>}
    </>
  );
}
