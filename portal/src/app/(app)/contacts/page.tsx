import Link from "next/link";
import { Mail, Plus } from "lucide-react";
import { listContacts } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { isDecisionMaker } from "@/lib/rules";
import { Badge, fmtDate, Input, LinkButton, Notice, PageHead, Pager, Select, statusOf, bandCls, bandSearchCls, bandSelectCls } from "@/components/ui";
import { Submit } from "@/components/client";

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
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-sm text-ash-500 [&_th]:font-[450]"><tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Title</th><th className="px-4 py-3">Brand</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Outreach</th></tr></thead>
          <tbody className="divide-y divide-line">
            {res.rows.map((c) => {
              const last = res.last[c.Id];
              return (
                <tr key={c.Id} className="transition-colors hover:bg-ash-50">
                  <td className="px-4 py-3"><Link href={`/contacts/${c.Id}`} className="font-[450] hover:text-ink-700">{c.Name}</Link></td>
                  <td className="px-4 py-3">{c.Title ?? "—"} {isDecisionMaker(c.Title, res.titles) && <Badge tone="green">DM</Badge>}</td>
                  <td className="px-4 py-3">{c.Account ? <Link href={`/brands/${c.Account.Id}`} className="hover:text-ink-700">{c.Account.Name}</Link> : "—"}</td>
                  <td className="px-4 py-3">{c.Email ? <a href={`mailto:${c.Email}`} className="inline-flex items-center gap-1 text-ink-600 hover:underline"><Mail size={13} />{c.Email}</a> : "—"}</td>
                  <td className="px-4 py-3">{last ? <span className="flex items-center gap-2"><Badge tone={statusOf(last).tone}>{statusOf(last).label}</Badge><span className="text-xs text-ash-400">{fmtDate(last.CreatedDate)}</span></span> : <span className="text-ash-400">Not contacted</span>}</td>
                </tr>
              );
            })}
            {!res.rows.length && <tr><td colSpan={5} className="px-4 py-12 text-center text-ash-500">No contacts match.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={res.page} pages={res.pages} href={(p) => qs({ page: String(p) })} />
    </>
  );
}
