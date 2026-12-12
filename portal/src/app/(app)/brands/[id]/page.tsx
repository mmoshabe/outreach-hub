import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Mail, Phone, Plus } from "lucide-react";
import { getBrand, STAGES } from "@/lib/data";
import { requireUser, USERS } from "@/lib/session";
import { holder, isDecisionMaker, parseSignals } from "@/lib/rules";
import { loadSettings } from "@/lib/settings";
import { picklists } from "@/lib/salesforce";
import * as A from "@/lib/actions";
import { Badge, Card, Empty, Field, fmtDate, fmtMoney, gmailLink, Hidden, Input, Notice, Score, Select, signalShort, statusOf, Tabs, Textarea } from "@/components/ui";
import { ConfirmSubmit, Editable, Reveal, Submit } from "@/components/client";
import { BrandFields } from "../brand-form";

type SP = { tab?: string; notice?: string; ok?: string };

export default async function BrandPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [found, settings, acc] = await Promise.all([getBrand(id), loadSettings(), picklists("Account")]);
  if (!found) notFound();
  const { brand: b, contacts, deals, tasks, history } = found;
  const tab = sp.tab ?? "overview";
  const from = `/brands/${b.Id}?tab=${tab}`;
  const h = holder(b), mine = !!user.rep && h === user.rep, manager = user.role === "manager";
  const signals = parseSignals(b.Prospect_Signals__c);
  const deal = deals[0];
  const emails = tasks.filter((t) => t.Outreach_Status__c);
  const activity = tasks;
  return (
    <>
      <Link href="/brands" className="text-sm text-slate-500 hover:text-slate-800">← Brands</Link>
      <div className="mb-5 mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Score value={b.Prospect_Score__c} size="lg" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{b.Name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              {b.Website_Domain__c && <a href={`https://${b.Website_Domain__c}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-indigo-700">{b.Website_Domain__c}<ExternalLink size={12} /></a>}
              {b.Industry && <span>· {b.Industry}</span>}
              {(b.BillingCity || b.BillingCountry) && <span>· {[b.BillingCity, b.BillingCountry].filter(Boolean).join(", ")}</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {b.Prospect_Conflict__c ? <Badge tone="red">{b.Prospect_Conflict__c}</Badge> : h ? <Badge tone={mine ? "green" : "blue"}>Owner: {mine ? "you" : h} since {fmtDate(b.Claimed_On__c)}</Badge> : <Badge>Free to claim</Badge>}
              {b.Research_Status__c && <Badge tone={b.Research_Status__c === "Not a Fit" ? "grey" : "indigo"}>{b.Research_Status__c}</Badge>}
              {b.Last_Outreach__c && <Badge>Last outreach {fmtDate(b.Last_Outreach__c)}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {user.rep && !mine && !b.Prospect_Conflict__c && <form action={A.claimAction}><Hidden values={{ id: b.Id, from }} /><Submit pendingText="Claiming…">Claim brand</Submit></form>}
          {(mine || (manager && h)) && deal && <form action={A.draftNowAction}><Hidden values={{ id: b.Id, from }} /><Submit variant="secondary" pendingText="Starting…">Draft emails now</Submit></form>}
          {(mine || (manager && b.Sales_Rep__c)) && <form action={A.releaseAction}><Hidden values={{ id: b.Id, from }} /><Submit variant="secondary" pendingText="Releasing…">Release</Submit></form>}
          {manager && !b.Prospect_Conflict__c && (
            <form action={A.reassignAction} className="flex items-center gap-1"><Hidden values={{ id: b.Id, from }} />
              <Select name="rep" required className="w-36" placeholder="Assign to…" options={USERS.filter((u) => u.rep && u.rep !== h).map((u) => u.rep!)} />
              <Submit variant="secondary" pendingText="…">Assign</Submit></form>)}
          {b.Research_Status__c !== "Not a Fit"
            ? <form action={A.brandStatusAction}><Hidden values={{ id: b.Id, from, status: "Not a Fit" }} /><Submit variant="ghost" pendingText="…">Not a fit</Submit></form>
            : <form action={A.brandStatusAction}><Hidden values={{ id: b.Id, from, status: "Researched" }} /><Submit variant="ghost" pendingText="…">Back on the list</Submit></form>}
        </div>
      </div>
      <Notice text={sp.notice} ok={sp.ok} />
      <Tabs active={tab} items={[
        { key: "overview", href: `/brands/${b.Id}?tab=overview`, label: "Overview" },
        { key: "people", href: `/brands/${b.Id}?tab=people`, label: `People (${contacts.length})` },
        { key: "deal", href: `/brands/${b.Id}?tab=deal`, label: "Deal" },
        { key: "activity", href: `/brands/${b.Id}?tab=activity`, label: `Activity (${activity.length})` },
      ]} />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card title="Details and signals">
              <Editable label="Edit brand" view={
                <div className="space-y-5">
                  {b.Description && <p className="whitespace-pre-wrap text-sm text-slate-700">{b.Description}</p>}
                  <div>
                    <div className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Why this brand, why now</div>
                    {signals.length ? <ul className="space-y-2">{signals.map((s, i) => (
                      <li key={i} className="flex gap-3 text-sm"><span className="shrink-0"><Badge tone="violet">{signalShort(s.signal)}</Badge></span>
                        <span className="text-slate-700">{s.text} {s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-indigo-600 hover:underline">source<ExternalLink size={11} /></a> : <span className="text-xs text-amber-700">(no source)</span>}</span></li>))}</ul>
                      : <Empty>No signals yet. Add what makes this brand worth approaching now.</Empty>}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
                    <div><dt className="text-slate-500">Employees</dt><dd>{b.NumberOfEmployees ?? "–"}</dd></div>
                    <div><dt className="text-slate-500">Researched</dt><dd>{fmtDate(b.Last_Researched__c)}</dd></div>
                    <div><dt className="text-slate-500">Approved by</dt><dd>{b.Reviewed_By__c ?? "–"}</dd></div>
                  </dl>
                </div>}>
                <BrandFields b={b} settings={settings} statuses={acc.Research_Status__c} action={A.updateBrandAction} from={from} submit="Save changes" />
              </Editable>
            </Card>
            <Card title="Outreach so far" action={<Link href={`/brands/${b.Id}?tab=activity`} className="text-sm text-indigo-600 hover:underline">All activity</Link>}>
              {emails.length ? <ul className="divide-y divide-slate-100">{emails.map((t) => {
                const s = statusOf(t);
                return <li key={t.Id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"><span><span className="font-medium">{t.Who?.Name}</span> <span className="text-slate-500">· {t.Subject.replace(/^(Email draft ready in your mailbox|Sent|Replied \([^)]*\)): /, "")}</span></span><Badge tone={s.tone}>{s.label}</Badge></li>;
              })}</ul> : <Empty>{h ? "Drafts appear here a few minutes after the claim." : "Claim the brand to draft first emails to its decision-makers."}</Empty>}
            </Card>
          </div>
          <div className="space-y-6">
            <Card title="Decision-makers" action={<Link href={`/brands/${b.Id}?tab=people`} className="text-sm text-indigo-600 hover:underline">Manage</Link>}>
              {contacts.length ? <ul className="space-y-3 text-sm">{contacts.map((c) => (
                <li key={c.Id}><Link href={`/contacts/${c.Id}`} className="font-medium hover:text-indigo-700">{c.Name}</Link>
                  <div className="text-slate-500">{c.Title ?? "—"}{!isDecisionMaker(c.Title, settings.decision_maker_titles) && <span className="ml-1 text-xs text-amber-700">(not a decision-maker)</span>}</div></li>))}</ul>
                : <Empty>No contacts yet. <Link href={`/brands/${b.Id}?tab=people`} className="text-indigo-600 hover:underline">Add one</Link> or <Link href="/import" className="text-indigo-600 hover:underline">import</Link>.</Empty>}
            </Card>
            <Card title="Deal">
              {deal ? <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between gap-2"><dt className="text-slate-500">Stage</dt><dd><Badge tone="indigo">{deal.StageName}</Badge></dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-500">Value</dt><dd>{fmtMoney(deal.Amount)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-500">Close</dt><dd>{fmtDate(deal.CloseDate)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-500">Drafts</dt><dd>{deal.Draft_Status__c ?? "–"}</dd></div>
                <Link href={`/deals/${deal.Id}`} className="mt-2 inline-block text-indigo-600 hover:underline">Open deal</Link>
              </dl> : <Empty>A deal opens when a rep claims the brand.</Empty>}
            </Card>
            {history.length > 0 && <Card title="Ownership history"><ul className="space-y-1.5 text-sm text-slate-600">{history.map((x, i) => <li key={i}>{x.OldValue ?? "nobody"} → <span className="font-medium text-slate-800">{x.NewValue ?? "nobody"}</span> <span className="text-slate-400">· {fmtDate(x.CreatedDate)}</span></li>)}</ul></Card>}
            {manager && <Card title="Danger zone"><form action={A.deleteBrandAction}><Hidden values={{ id: b.Id, from }} /><ConfirmSubmit confirm="Delete this brand, its contacts and deal?">Delete brand</ConfirmSubmit></form></Card>}
          </div>
        </div>
      )}

      {tab === "people" && (
        <div className="space-y-6">
          <Card title={`People at ${b.Name}`} action={
            <Reveal label={<><Plus size={16} />Add person</>}>
              <ContactForm accountId={b.Id} from={from} />
            </Reveal>} pad={false}>
            {contacts.length ? <table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-2.5">Name</th><th className="px-5 py-2.5">Title</th><th className="px-5 py-2.5">Email</th><th className="px-5 py-2.5">Phone</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">{contacts.map((c) => (
                <tr key={c.Id}><td className="px-5 py-3"><Link href={`/contacts/${c.Id}`} className="font-medium hover:text-indigo-700">{c.Name}</Link></td>
                  <td className="px-5 py-3">{c.Title ?? "—"} {isDecisionMaker(c.Title, settings.decision_maker_titles) ? <Badge tone="green">Decision-maker</Badge> : null}</td>
                  <td className="px-5 py-3">{c.Email ? <a className="inline-flex items-center gap-1 text-indigo-600 hover:underline" href={`mailto:${c.Email}`}><Mail size={13} />{c.Email}</a> : "—"}</td>
                  <td className="px-5 py-3">{c.Phone || c.MobilePhone ? <a className="inline-flex items-center gap-1" href={`tel:${c.Phone || c.MobilePhone}`}><Phone size={13} />{c.Phone || c.MobilePhone}</a> : "—"}</td>
                  <td className="px-5 py-3 text-right"><Link href={`/contacts/${c.Id}`} className="text-indigo-600 hover:underline">Edit</Link></td></tr>))}</tbody></table>
              : <div className="p-5"><Empty>No people yet. Add them here, or paste an export on <Link href="/import" className="text-indigo-600 hover:underline">Import contacts</Link>.</Empty></div>}
          </Card>
        </div>
      )}

      {tab === "deal" && (deal ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2" title={deal.Name} action={<Link href={`/deals/${deal.Id}`} className="text-sm text-indigo-600 hover:underline">Full deal page</Link>}>
            <DealQuick dealId={deal.Id} stage={deal.StageName} from={from} />
            <p className="mt-3 text-sm text-slate-500">Value {fmtMoney(deal.Amount)} · close {fmtDate(deal.CloseDate)} · next step: {deal.NextStep ?? "–"}</p>
          </Card>
          <Card title="People on the deal">
            {deal.OpportunityContactRoles?.records.length ? <ul className="space-y-2 text-sm">{deal.OpportunityContactRoles.records.map((r) => <li key={r.Id}><span className="font-medium">{r.Contact.Name}</span> <span className="text-slate-500">· {r.Role ?? "—"}</span></li>)}</ul> : <Empty>Added when drafts are written.</Empty>}
          </Card>
        </div>
      ) : <Empty>No deal yet. A deal opens automatically when a rep claims {b.Name}.</Empty>)}

      {tab === "activity" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2" title="Timeline" pad={false}>
            {activity.length ? <ol className="divide-y divide-slate-100">{activity.map((t) => {
              const s = statusOf(t), link = gmailLink(t.Gmail_Thread_Id__c);
              return (
                <li key={t.Id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium text-slate-800">{t.Subject.replace(/^Note: /, "")}</span><Badge tone={s.tone}>{s.label}</Badge></div>
                  <div className="mt-0.5 text-xs text-slate-500">{fmtDate(t.CreatedDate)}{t.Who ? ` · ${t.Who.Name}` : ""}{t.Lead_Angle__c ? ` · opening: ${signalShort(t.Lead_Angle__c)}` : ""}
                    {link && <> · <a href={link} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">open in Gmail</a></>}</div>
                  {t.Description && <details className="mt-2 text-sm"><summary className="cursor-pointer text-indigo-600">Show text</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-slate-700">{t.Description}</pre></details>}
                </li>);
            })}</ol> : <div className="p-5"><Empty>Nothing yet.</Empty></div>}
          </Card>
          <div className="space-y-6">
            <Card title="Add a note">
              <form action={A.addNoteAction} className="space-y-3"><Hidden values={{ whatId: b.Id, from }} />
                <Textarea name="text" required placeholder="e.g. Met their CMO at a conference; follow up after the US launch." />
                <Submit>Save note</Submit></form>
            </Card>
            <Card title="Add a task">
              <form action={A.createTaskAction} className="space-y-3"><Hidden values={{ whatId: deal?.Id ?? b.Id, from }} />
                <Input name="subject" required placeholder="e.g. Call Ana about the hospitality package" />
                <div className="grid grid-cols-2 gap-2"><Input name="due" type="date" /><Select name="priority" defaultValue="Normal" options={["High", "Normal", "Low"]} /></div>
                <Select name="whoId" placeholder="About a person (optional)" options={contacts.map((c) => ({ value: c.Id, label: c.Name }))} />
                <Submit>Add task</Submit></form>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function ContactForm({ accountId, from }: { accountId: string; from: string }) {
  return (
    <form action={A.createContactAction} className="grid gap-3 p-1 md:grid-cols-3"><Hidden values={{ accountId, from }} />
      <Field label="First name"><Input name="first" /></Field>
      <Field label="Last name"><Input name="last" required /></Field>
      <Field label="Job title"><Input name="title" placeholder="e.g. Chief Marketing Officer" /></Field>
      <Field label="Email"><Input name="email" type="email" /></Field>
      <Field label="Phone"><Input name="phone" /></Field>
      <Field label="Mobile"><Input name="mobile" /></Field>
      <div className="md:col-span-3"><Submit>Add person</Submit></div>
    </form>
  );
}

function DealQuick({ dealId, stage, from }: { dealId: string; stage: string; from: string }) {
  return (
    <form action={A.moveDealAction} className="flex flex-wrap items-end gap-2"><Hidden values={{ id: dealId, from }} />
      <Field label="Stage"><Select name="stage" defaultValue={stage} options={STAGES} className="w-56" /></Field>
      <Submit variant="secondary">Update stage</Submit>
    </form>
  );
}
