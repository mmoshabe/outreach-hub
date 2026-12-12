import Link from "next/link";
import { Mail, Plus } from "lucide-react";
import { listContacts } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { isDecisionMaker } from "@/lib/rules";
import { Badge, fmtDate, Input, LinkButton, Notice, PageHead, Pager, Select, statusOf } from "@/components/ui";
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
      <form className="mb-4 grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:grid-cols-[2fr_1fr_auto]">
        <Input name="q" defaultValue={sp.q} placeholder="Search name, email, title or brand" />
        <Select name="dm" defaultValue={sp.dm ?? ""} placeholder="Everyone" options={[{ value: "yes", label: "Decision-makers only" }, { value: "no", label: "Not decision-makers" }, ...(user.rep ? [{ value: "mine", label: "At my brands" }] : [])]} />
        <Submit variant="secondary" pendingText="…">Filter</Submit>
      </form>
      <div className="mb-2 text-sm text-slate-500">{res.total} contact{res.total === 1 ? "" : "s"}</div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Title</th><th className="px-4 py-3">Brand</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Outreach</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {res.rows.map((c) => {
              const last = res.last[c.Id];
              return (
                <tr key={c.Id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3"><Link href={`/contacts/${c.Id}`} className="font-medium hover:text-indigo-700">{c.Name}</Link></td>
                  <td className="px-4 py-3">{c.Title ?? "—"} {isDecisionMaker(c.Title, res.titles) && <Badge tone="green">DM</Badge>}</td>
                  <td className="px-4 py-3">{c.Account ? <Link href={`/brands/${c.Account.Id}`} className="hover:text-indigo-700">{c.Account.Name}</Link> : "—"}{c.Account?.Sales_Rep__c && <span className="ml-1 text-xs text-slate-400">({c.Account.Sales_Rep__c})</span>}</td>
                  <td className="px-4 py-3">{c.Email ? <a href={`mailto:${c.Email}`} className="inline-flex items-center gap-1 text-indigo-600 hover:underline"><Mail size={13} />{c.Email}</a> : "—"}</td>
                  <td className="px-4 py-3">{last ? <span className="flex items-center gap-2"><Badge tone={statusOf(last).tone}>{statusOf(last).label}</Badge><span className="text-xs text-slate-400">{fmtDate(last.CreatedDate)}</span></span> : <span className="text-slate-400">Not contacted</span>}</td>
                </tr>
              );
            })}
            {!res.rows.length && <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">No contacts match.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={res.page} pages={res.pages} href={(p) => qs({ page: String(p) })} />
    </>
  );
}
