import Link from "next/link";
import { Mail, Plus } from "lucide-react";
import { listContacts } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { isDecisionMaker } from "@/lib/rules";
import { Badge, fmtDate, Input, LinkButton, Notice, PageHead, Pager, Select, statusOf, bandCls, bandSearchCls, bandSelectCls, PersonOrBot } from "@/components/ui";
import { Submit } from "@/components/client";
import { DataTable } from "@/components/data-table";

type SP = { q?: string; dm?: string; page?: string; notice?: string; ok?: string };

export default async function Contacts({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const res = await listContacts({ ...sp, page: Number(sp.page) || 1 }, user);
  const qs = (over: Partial<SP>) => `/contacts?${new URLSearchParams(Object.entries({ ...sp, notice: undefined, ok: undefined, ...over }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <PageHead title="Contacts" sub="Everyone at the brands on the shared list. Each person is stored once, whoever exported them.">
        <LinkButton href="/import">Import</LinkButton>
        <LinkButton href="/contacts/new" variant="primary"><Plus size={16} />Add contact</LinkButton>
      </PageHead>
      <Notice text={sp.notice} ok={sp.ok} />
      <form className={bandCls}>
        <Select className={bandSelectCls} name="dm" defaultValue={sp.dm ?? ""} placeholder="Everyone" options={[{ value: "yes", label: "Decision-makers only" }, { value: "no", label: "Not decision-makers" }, ...(user.rep ? [{ value: "mine", label: "At my brands" }] : [])]} />
        <Input type="search" className={bandSearchCls} name="q" defaultValue={sp.q} placeholder="Search name, email, title or brand" />
        <Submit variant="secondary" pendingText="…">Filter</Submit>
      </form>
      <div className="mb-2 text-sm text-ash-500">{res.total} contact{res.total === 1 ? "" : "s"}</div>
      <DataTable label="Contacts" search={false} empty="No contacts match."
        columns={[{ label: "Name" }, { label: "Title" }, { label: "Decision-maker", filter: true, name: "Decision-maker" }, { label: "Brand", filter: true }, { label: "Email" }, { label: "Outreach", filter: true }, { label: "Added" }, { label: "Added by", filter: true }]}
        rows={res.rows.map((c) => {
          const last = res.last[c.Id], st = last ? statusOf(last) : null, dm = isDecisionMaker(c.Title, res.titles);
          return { id: c.Id, href: `/contacts/${c.Id}`, values: [c.Name, c.Title ?? "", dm ? "Yes" : "No", c.Account?.Name ?? "", c.Email ?? "", st?.label ?? "Not contacted", c.CreatedDate ?? null, c.Added_By__c ?? "Not recorded"],
            cells: [
              <Link key="n" href={`/contacts/${c.Id}`} className="font-[450] hover:text-ink-700">{c.Name}</Link>, c.Title ?? "—",
              dm ? <Badge key="d" tone="green">DM</Badge> : <span key="d" className="text-ash-400">–</span>,
              c.Account ? <Link key="b" href={`/brands/${c.Account.Id}`} className="hover:text-ink-700">{c.Account.Name}</Link> : "—",
              c.Email ? <a key="e" href={`mailto:${c.Email}`} className="inline-flex items-center gap-1 text-ink-600 hover:underline"><Mail size={13} />{c.Email}</a> : "—",
              last && st ? <span key="o" className="flex items-center gap-2"><Badge tone={st.tone}>{st.label}</Badge><span className="text-xs text-ash-400">{fmtDate(last.CreatedDate)}</span></span> : <span key="o" className="text-ash-400">Not contacted</span>,
              <span key="c" className="whitespace-nowrap text-ash-500">{fmtDate(c.CreatedDate)}</span>,
              c.Added_By__c ? <span key="by" className="text-xs"><PersonOrBot name={c.Added_By__c} /></span> : <span key="by" className="text-xs text-ash-400">–</span>,
            ] };
        })} />
      <Pager page={res.page} pages={res.pages} href={(p) => qs({ page: String(p) })} />
    </>
  );
}
