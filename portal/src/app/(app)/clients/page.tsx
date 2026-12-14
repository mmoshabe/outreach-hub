import Link from "next/link";
import { Plus } from "lucide-react";
import { listClients, listDeals, OPEN_STAGES } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { Badge, LinkButton, Notice, PageHead, fmtDate } from "@/components/ui";

export default async function Clients({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const [sp, clients, deals] = await Promise.all([searchParams, listClients(user), listDeals(user, "all")]);
  return (
    <>
      <PageHead title="Clients" sub="The sports properties the agency represents. Each has its own pitch and rep; every brand, contact and reply is shared across them.">
        {user.role === "manager" && <LinkButton href="/clients/new" variant="primary"><Plus size={16} />Add client</LinkButton>}
      </PageHead>
      <Notice text={sp.notice} ok={sp.ok} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {clients.map((c) => {
          const ds = deals.filter((d) => d.Client__c === c.Id), open = ds.filter((d) => OPEN_STAGES.includes(d.StageName));
          return (
            <Link key={c.Id} href={`/clients/${c.Id}`} className="rounded-xl border border-line bg-white p-4 transition-colors hover:bg-ash-50">
              <div className="flex items-start justify-between gap-2"><div className="text-base font-[520] text-ash-900">{c.Name}</div>
                <div className="flex gap-1">{c.Confidential__c && <Badge tone="amber">Confidential</Badge>}{!c.Active__c && <Badge tone="grey">Inactive</Badge>}</div></div>
              <div className="mt-1 text-sm text-ash-500">{[c.Sport__c, c.Region__c].filter(Boolean).join(" · ") || "–"}</div>
              <p className="mt-3 line-clamp-3 text-sm text-ash-600">{c.Pitch__c}</p>
              <div className="mt-4 flex flex-wrap gap-3 text-xs text-ash-500"><span>Rep: <span className="font-[450] text-ash-700">{c.Sales_Rep__c ?? "–"}</span></span><span>{open.length} open deal{open.length === 1 ? "" : "s"}</span><span>Added {fmtDate(c.CreatedDate)}{c.Added_By__c ? ` by ${c.Added_By__c}` : ""}</span></div>
            </Link>);
        })}
        {!clients.length && <p className="text-sm text-ash-500">No clients yet.</p>}
      </div>
    </>
  );
}
