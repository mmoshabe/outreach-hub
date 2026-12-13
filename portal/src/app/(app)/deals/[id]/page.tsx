import Link from "next/link";
import { notFound } from "next/navigation";
import { clientLabel, getDeal, STAGES } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { picklists } from "@/lib/salesforce";
import * as A from "@/lib/actions";
import { Badge, Card, Empty, Field, fmtDate, fmtMoney, Hidden, Input, Notice, PageHead, Select, statusOf, Textarea } from "@/components/ui";
import { Editable, Submit } from "@/components/client";

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [found, opp] = await Promise.all([getDeal(id), picklists("Opportunity")]);
  if (!found) notFound();
  const { deal: d, tasks, contacts } = found;
  const from = `/deals/${d.Id}`;
  const roles = d.OpportunityContactRoles?.records ?? [];
  const idx = STAGES.indexOf(d.StageName);
  return (
    <>
      <PageHead back={{ href: "/deals", label: "Deals" }} title={d.Name}
        sub={<span>{d.Account && <Link href={`/brands/${d.Account.Id}`} className="text-indigo-600 hover:underline">{d.Account.Name}</Link>}{d.Client__r && <> · for {clientLabel(user, d)}</>}{d.Sales_Rep__c && <> · rep {d.Sales_Rep__c}</>}</span>} />
      <Notice text={sp.notice} ok={sp.ok} />
      <ol className="mb-6 flex overflow-x-auto rounded-xl border border-slate-200 bg-white text-xs shadow-sm">
        {STAGES.map((s, i) => (
          <li key={s} className="flex-1">
            <form action={A.moveDealAction}><Hidden values={{ id: d.Id, from, stage: s }} />
              <button className={`w-full whitespace-nowrap px-3 py-2.5 font-medium transition ${s === d.StageName ? (s === "Lost" ? "bg-rose-600 text-white" : "bg-indigo-600 text-white") : i < idx && d.StageName !== "Lost" ? "bg-indigo-50 text-indigo-700 hover:bg-indigo-100" : "text-slate-500 hover:bg-slate-50"}`}>{s}</button>
            </form>
          </li>
        ))}
      </ol>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Deal details">
            <Editable label="Edit deal" view={
              <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-3">
                <div><dt className="text-slate-500">Stage</dt><dd><Badge tone="indigo">{d.StageName}</Badge></dd></div>
                <div><dt className="text-slate-500">Value</dt><dd>{fmtMoney(d.Amount)}</dd></div>
                <div><dt className="text-slate-500">Expected close</dt><dd>{fmtDate(d.CloseDate)}</dd></div>
                <div><dt className="text-slate-500">Partnership tier</dt><dd>{d.Partnership_Tier__c ?? "–"}</dd></div>
                <div><dt className="text-slate-500">Probability</dt><dd>{d.Probability != null ? `${d.Probability}%` : "–"}</dd></div>
                <div><dt className="text-slate-500">First emails</dt><dd>{d.Draft_Status__c ?? "–"}</dd></div>
                <div className="md:col-span-3"><dt className="text-slate-500">Next step</dt><dd>{d.NextStep ?? "–"}</dd></div>
                {d.Description && <div className="md:col-span-3"><dt className="text-slate-500">Notes</dt><dd className="whitespace-pre-wrap">{d.Description}</dd></div>}
              </dl>}>
              <form action={A.updateDealAction} className="space-y-4"><Hidden values={{ id: d.Id, from }} />
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Deal name" className="md:col-span-2"><Input name="name" required defaultValue={d.Name} /></Field>
                  <Field label="Stage"><Select name="stage" defaultValue={d.StageName} options={STAGES} /></Field>
                  <Field label="Partnership tier" hint="Required from Discovery Meeting onwards."><Select name="tier" defaultValue={d.Partnership_Tier__c ?? ""} placeholder="—" options={opp.Partnership_Tier__c ?? []} /></Field>
                  <Field label="Value (USD)" hint="Needed from Proposal onwards."><Input name="amount" inputMode="decimal" defaultValue={d.Amount ?? ""} /></Field>
                  <Field label="Expected close"><Input name="close" type="date" defaultValue={d.CloseDate} /></Field>
                  <Field label="Next step" className="md:col-span-2"><Input name="next" defaultValue={d.NextStep ?? ""} /></Field>
                </div>
                <Field label="Notes"><Textarea name="description" defaultValue={d.Description ?? ""} /></Field>
                <Submit>Save deal</Submit>
              </form>
            </Editable>
          </Card>
          <Card title="Activity" pad={false}>
            {tasks.length ? <ol className="divide-y divide-slate-100">{tasks.map((t) => { const s = statusOf(t); return (
              <li key={t.Id} className="px-5 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{t.Subject.replace(/^Note: /, "")}</span><Badge tone={s.tone}>{s.label}</Badge></div>
                <div className="text-xs text-slate-500">{fmtDate(t.CreatedDate)}{t.Who ? ` · ${t.Who.Name}` : ""}</div>
                {t.Description && <details className="mt-2 text-sm"><summary className="cursor-pointer text-indigo-600">Show text</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-slate-700">{t.Description}</pre></details>}</li>); })}</ol>
              : <div className="p-5"><Empty>No activity yet.</Empty></div>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="People on the deal">
            {roles.length ? <ul className="mb-4 space-y-2 text-sm">{roles.map((r) => (
              <li key={r.Id} className="flex items-center justify-between gap-2"><span><Link href={`/contacts/${r.ContactId}`} className="font-medium hover:text-indigo-700">{r.Contact.Name}</Link><span className="block text-xs text-slate-500">{r.Role ?? "—"} · {r.Contact.Title ?? ""}</span></span>
                <form action={A.removeRoleAction}><Hidden values={{ roleId: r.Id, from }} /><Submit variant="ghost" pendingText="…" className="!px-2 !py-1 text-xs">Remove</Submit></form></li>))}</ul>
              : <div className="mb-4"><Empty>Nobody yet.</Empty></div>}
            <form action={A.addRoleAction} className="space-y-2"><Hidden values={{ id: d.Id, from }} />
              <Select name="contactId" required placeholder="Add a person…" options={contacts.filter((c) => !roles.some((r) => r.ContactId === c.Id)).map((c) => ({ value: c.Id, label: `${c.Name}${c.Title ? `, ${c.Title}` : ""}` }))} />
              <Select name="role" defaultValue="Decision Maker" options={["Decision Maker", "Economic Buyer", "Influencer", "Evaluator", "Technical Buyer", "Business User", "Executive Sponsor", "Other"]} />
              <Submit variant="secondary">Add to deal</Submit>
            </form>
          </Card>
          <Card title="Add a note">
            <form action={A.addNoteAction} className="space-y-3"><Hidden values={{ whatId: d.Id, from }} /><Textarea name="text" required placeholder="What happened, what's next" /><Submit>Save note</Submit></form>
          </Card>
        </div>
      </div>
    </>
  );
}
