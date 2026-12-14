import Link from "next/link";
import { notFound } from "next/navigation";
import { getClient, OPEN_STAGES } from "@/lib/data";
import { listReps, requireUser } from "@/lib/session";
import * as A from "@/lib/actions";
import { Badge, Card, Empty, fmtDate, fmtMoney, Hidden, Notice, Stat, StatStrip, TopBar } from "@/components/ui";
import { ConfirmSubmit, Editable } from "@/components/client";
import { ClientFields } from "../client-form";

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const found = await getClient(id, user);
  if (!found) notFound();
  const { client: c, deals, goBack, mine } = found;
  const from = `/clients/${c.Id}`;
  const open = deals.filter((d) => OPEN_STAGES.includes(d.StageName));
  const fresh = goBack.filter((g) => !g.approached);
  return (
    <>
      <TopBar title={c.Name} back={{ href: "/clients", label: "Clients" }} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-[520] leading-7 tracking-[-0.01em]">{c.Name}</h1>
          <div className="mt-2 flex flex-wrap gap-2">{c.Sport__c && <Badge tone="indigo">{c.Sport__c}</Badge>}{c.Region__c && <Badge tone="violet">{c.Region__c}</Badge>}
            {c.Confidential__c && <Badge tone="amber">Confidential</Badge>}{!c.Active__c && <Badge tone="grey">Inactive</Badge>}<Badge>Rep: {c.Sales_Rep__c ?? "–"}</Badge></div>
        </div>
      </div>
      <Notice text={sp.notice} ok={sp.ok} />
      <StatStrip>
        <Stat label="Go back to" value={fresh.length} hint="brands that already said they want this" />
        <Stat label="Open deals" value={open.length} href={`/deals?scope=${c.Id}`} />
        <Stat label="Pipeline" value={fmtMoney(open.reduce((t, d) => t + (d.Amount ?? 0), 0))} />
      </StatStrip>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Go back to: brands that told us they want this" pad={false}>
            {goBack.length ? <ul className="divide-y divide-line">{goBack.map(({ insight: i, why, clientName, approached }) => (
              <li key={i.Id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/brands/${i.Account__c}`} className="font-[450] text-ash-900 hover:text-ink-700">{i.Account__r?.Name}</Link>
                  <div className="flex flex-wrap gap-1">{why.map((w) => <Badge key={w} tone="violet">{w}</Badge>)}{approached ? <Badge tone="blue">Already pitched for {c.Name}</Badge> : <Badge tone="green">Not yet pitched for {c.Name}</Badge>}</div>
                </div>
                {i.Summary__c && <p className="mt-1 text-sm text-ash-700">{i.Summary__c}</p>}
                {i.Quote__c && <blockquote className="mt-1 border-l-2 border-ash-200 pl-2 text-sm text-ash-600">“{i.Quote__c}”</blockquote>}
                <div className="mt-1 text-xs text-ash-500">{i.Contact__r ? `${i.Contact__r.Name}${i.Contact__r.Title ? `, ${i.Contact__r.Title}` : ""}` : "Someone at the brand"} · {fmtDate(i.Captured_On__c ?? i.CreatedDate)}{clientName ? ` · while we pitched ${clientName}` : ""}{i.Timing__c ? ` · timing: ${i.Timing__c}` : ""}</div>
                {!approached && <div className="mt-2"><Link href={`/brands/${i.Account__c}`} className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">Open the brand and start outreach for {c.Name} →</Link></div>}
              </li>))}</ul>
              : <div className="p-5"><Empty>No brand has told us it wants {[c.Region__c, c.Sport__c].filter(Boolean).join(" or ") || "this"} yet. Insights are captured from replies and notes on every client&apos;s outreach.</Empty></div>}
          </Card>
          <Card title="Deals" pad={false}>
            {deals.length ? <table className="w-full text-sm"><thead className="border-b border-line text-left text-sm text-ash-500 [&_th]:font-[450]"><tr><th className="px-5 py-2.5">Brand</th><th className="px-5 py-2.5">Rep</th><th className="px-5 py-2.5">Stage</th><th className="px-5 py-2.5">Value</th><th className="px-5 py-2.5">Drafts</th></tr></thead>
              <tbody className="divide-y divide-line">{deals.map((d) => <tr key={d.Id}><td className="px-5 py-2.5"><Link href={`/deals/${d.Id}`} className="font-[450] hover:text-ink-700">{d.Account?.Name}</Link></td><td className="px-5 py-2.5">{d.Sales_Rep__c ?? "–"}</td><td className="px-5 py-2.5"><Badge tone="indigo">{d.StageName}</Badge></td><td className="px-5 py-2.5">{fmtMoney(d.Amount)}</td><td className="px-5 py-2.5 text-ash-500">{d.Draft_Status__c ?? "–"}</td></tr>)}</tbody></table>
              : <div className="p-5"><Empty>No deals yet. Open a brand and start outreach for {c.Name}.</Empty></div>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Pitch">
            {mine ? <Editable label="Edit client" view={<ClientView c={c} />}><ClientFields c={c} reps={await listReps()} action={A.updateClientAction} from={from} submit="Save client" /></Editable> : <ClientView c={c} />}
          </Card>
          {user.role === "manager" && <Card title="Danger zone"><form action={A.deleteClientAction}><Hidden values={{ id: c.Id, from }} /><ConfirmSubmit confirm="Delete this client? Only possible if it has no deals.">Delete client</ConfirmSubmit></form></Card>}
        </div>
      </div>
    </>
  );
}

function ClientView({ c }: { c: { Pitch__c: string | null; Ask__c: string | null; Partner_Categories__c: string | null } }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="whitespace-pre-wrap text-ash-700">{c.Pitch__c}</p>
      <div><span className="text-ash-500">The ask: </span>{c.Ask__c ?? "–"}</div>
      <div><span className="text-ash-500">Existing partners in: </span>{c.Partner_Categories__c ?? "–"}</div>
    </div>
  );
}
