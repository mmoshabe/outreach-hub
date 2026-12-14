import Link from "next/link";
import { clientLabel, listClients, listDeals, STAGES } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { moveDealAction } from "@/lib/actions";
import { Badge, fmtDate, fmtMoney, Hidden, Notice, PageHead, Tabs, PersonLink } from "@/components/ui";
import { Submit } from "@/components/client";

export default async function Deals({ searchParams }: { searchParams: Promise<{ scope?: string; notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const scope = sp.scope ?? (user.rep ? "mine" : "all");
  const [deals, clients] = await Promise.all([listDeals(user, scope), listClients(user)]);
  const from = `/deals?scope=${scope}`;
  return (
    <>
      <PageHead title="Deals" sub="Every sponsorship deal, by stage. Move a deal with the stage picker on its card; Salesforce's stage rules still apply." />
      <Notice text={sp.notice} ok={sp.ok} />
      <Tabs active={scope} items={[...(user.rep ? [{ key: "mine", href: "/deals?scope=mine", label: "My deals" }] : []), { key: "all", href: "/deals?scope=all", label: "All deals" },
        ...clients.map((c) => ({ key: c.Id, href: `/deals?scope=${c.Id}`, label: c.Name }))]} />
      <div className="flex gap-4 overflow-x-auto pb-4">
        {STAGES.map((st) => {
          const col = deals.filter((d) => d.StageName === st);
          return (
            <div key={st} className="w-72 shrink-0">
              <div className="mb-2 flex items-center justify-between px-1 text-sm"><span className="font-[450] text-ash-900">{st}</span><span className="text-ash-400">{col.length} · {fmtMoney(col.reduce((s, d) => s + (d.Amount ?? 0), 0))}</span></div>
              <div className="min-h-24 space-y-2 rounded-xl bg-ash-100 p-1.5">
                {col.map((d) => (
                  <div key={d.Id} className="rounded-lg border border-line bg-ash-50 p-3">
                    <Link href={`/deals/${d.Id}`} className="block font-[450] text-ash-900 hover:text-ink-700">{d.Account?.Name ?? d.Name}</Link>
                    <div className="mt-1 flex flex-wrap gap-1 text-xs">
                      {d.Sales_Rep__c && <Badge tone={d.Sales_Rep__c === user.rep ? "green" : "blue"}><PersonLink name={d.Sales_Rep__c} className="!text-inherit" /></Badge>}{d.Client__r && <Badge>{clientLabel(user, d)}</Badge>}
                      {d.Partnership_Tier__c && <Badge tone="violet">{d.Partnership_Tier__c}</Badge>}
                      {d.Draft_Status__c === "Needs Fix" && <Badge tone="red">Draft needs fix</Badge>}
                    </div>
                    <div className="mt-2 text-xs text-ash-500"><span className="font-[450] text-ash-700">{d.Amount ? fmtMoney(d.Amount) : "No value yet"}</span><span className="mx-1.5 text-ash-300">/</span>Closes {fmtDate(d.CloseDate)}</div>
                    {d.NextStep && <div className="mt-1 truncate text-xs text-ash-600">Next: {d.NextStep}</div>}
                    <form action={moveDealAction} className="mt-2 flex gap-1"><Hidden values={{ id: d.Id, from }} />
                      <select name="stage" defaultValue={d.StageName} className="min-w-0 flex-1 rounded-full border border-ash-200 bg-white px-3 py-1 text-xs">{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
                      <Submit variant="secondary" pendingText="…" className="!px-2 !py-1 text-xs">Move</Submit>
                    </form>
                  </div>
                ))}
                {!col.length && <div className="px-2 py-6 text-center text-xs text-ash-400">No deals</div>}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
