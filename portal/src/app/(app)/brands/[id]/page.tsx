import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Mail, Phone, Plus, Sparkles } from "lucide-react";
import { canResearch, clientLabel, getBrand, OPEN_STAGES, RESEARCH_COST, researchState, STAGES } from "@/lib/data";
import { listUsers, requireUser } from "@/lib/session";
import { isDecisionMaker, parseSignals } from "@/lib/rules";
import { loadSettings } from "@/lib/settings";
import { picklists } from "@/lib/salesforce";
import * as A from "@/lib/actions";
import { Badge, Card, Empty, Field, fmtDate, fmtMoney, gmailLink, Hidden, Input, Notice, Score, Select, signalShort, statusOf, Tabs, Textarea, TopBar, PersonLink, RecordInfo, PersonOrBot } from "@/components/ui";
import { ConfirmSubmit, Editable, Reveal, Submit } from "@/components/client";
import { Spinner } from "@/components/motion";
import { BrandFields } from "../brand-form";
import { DealPeople } from "../../deals/people";
import { PeopleSearching, ResearchBanner } from "./research";

type SP = { tab?: string; notice?: string; ok?: string };

export default async function BrandPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requireUser();
  const USERS = await listUsers();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [found, settings, acc] = await Promise.all([getBrand(id, user), loadSettings(), picklists("Account")]);
  if (!found) notFound();
  const { brand: b, contacts, deals: allDeals, tasks, history, conversations, insights, clients, conflicts } = found;
  const deals = allDeals.filter((d) => d.Client__c);
  const tab = sp.tab ?? "overview";
  const from = `/brands/${b.Id}?tab=${tab}`;
  const manager = user.role === "manager";
  const active = deals.filter((d) => d.Sales_Rep__c && OPEN_STAGES.includes(d.StageName));
  const startable = clients.filter((c) => c.Active__c && !conflicts[c.Id] && !deals.some((d) => d.Client__c === c.Id && d.Sales_Rep__c));
  const mineFirst = [...startable].sort((x, y) => +(y.Sales_Rep__c === user.rep) - +(x.Sales_Rep__c === user.rep));
  const signals = parseSignals(b.Prospect_Signals__c);
  const deal = deals.find((d) => d.Sales_Rep__c === user.rep) ?? deals[0];
  const activity = tasks;
  const mayResearch = b.Research_Status__c !== "Not a Fit" && await canResearch(user, b, allDeals);
  const research = await researchState(b.Id);
  const researchLabel = b.Last_Researched__c ? "Research again" : "Research";
  // The button always shows; when it can't be used, it says why.
  const researchBlocked = b.Research_Status__c === "Not a Fit" ? "Marked Not a fit. Put it back on the list to research it."
    : !mayResearch ? `Only a manager, or the rep working ${b.Name}, can research it.`
    : research.today ? "Already researched today. One run per brand per day keeps AI costs down."
    : !b.Website_Domain__c ? "Add the brand's website first (Edit brand), so research finds the right company."
    : null;
  return (
    <>
      <TopBar title={b.Name} back={{ href: "/brands", label: "Brands" }} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Score value={b.Prospect_Score__c} size="lg" />
          <div>
            <h1 className="text-[22px] font-[520] leading-7 tracking-[-0.01em]">{b.Name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ash-500">
              {b.Website_Domain__c && <a href={`https://${b.Website_Domain__c}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink-700">{b.Website_Domain__c}<ExternalLink size={12} /></a>}
              {b.Industry && <span>· {b.Industry}</span>}
              {(b.BillingCity || b.BillingCountry) && <span>· {[b.BillingCity, b.BillingCountry].filter(Boolean).join(", ")}</span>}
            </div>
            <RecordInfo r={b} className="mt-1" />
            <div className="mt-2 flex flex-wrap gap-2">
              {active.length ? active.map((d) => <Badge key={d.Id} tone={d.Sales_Rep__c === user.rep ? "green" : "blue"}>{d.Sales_Rep__c === user.rep ? "You" : d.Sales_Rep__c} · {clientLabel(user, d)}</Badge>) : <Badge>Not approached yet</Badge>}
              {b.Research_Status__c && <Badge tone={b.Research_Status__c === "Not a Fit" ? "grey" : "indigo"}>{b.Research_Status__c}</Badge>}
              {b.Last_Outreach__c && <Badge>Last outreach {fmtDate(b.Last_Outreach__c)}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {b.Last_Researched__c && <span className="text-sm text-ash-500">Researched {fmtDate(b.Last_Researched__c)}</span>}
          {research.running
            ? <span role="status" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-tint px-3 text-sm text-ink-700"><Spinner size={13} />Researching…</span>
            : researchBlocked
              ? <span className="flex flex-col items-end gap-0.5">
                  <button type="button" disabled aria-describedby="research-why" className="inline-flex h-8 cursor-not-allowed items-center gap-1.5 rounded-full border border-line bg-fill px-3 text-sm text-ash-400"><Sparkles size={14} />{researchLabel}</button>
                  <span id="research-why" className="max-w-64 text-right text-xs text-ash-500">{researchBlocked}</span>
                </span>
              : <form action={A.researchAgainAction} title={`Claude searches the web for this brand: company details, current decision-makers and sourced signals. Fills empty fields only and re-scores it (${RESEARCH_COST}).`}>
                  <Hidden values={{ id: b.Id, from }} /><Submit variant="secondary" pendingText="Starting research…"><Sparkles size={14} />{researchLabel}</Submit></form>}
          {b.Research_Status__c !== "Not a Fit"
            ? <form action={A.brandStatusAction}><Hidden values={{ id: b.Id, from, status: "Not a Fit" }} /><Submit variant="ghost" pendingText="…">Not a fit</Submit></form>
            : <form action={A.brandStatusAction}><Hidden values={{ id: b.Id, from, status: "Researched" }} /><Submit variant="ghost" pendingText="…">Back on the list</Submit></form>}
        </div>
      </div>
      <Notice text={sp.notice} ok={sp.ok} />
      <ResearchBanner state={{ running: research.running, startedAt: research.startedAt, failed: research.failed && mayResearch, finished: research.finished }} />
      <Tabs active={tab} items={[
        { key: "overview", href: `/brands/${b.Id}?tab=overview`, label: "Overview" },
        { key: "people", href: `/brands/${b.Id}?tab=people`, label: `People (${contacts.length})` },
        { key: "deal", href: `/brands/${b.Id}?tab=deal`, label: `Deals (${deals.length})` },
        { key: "activity", href: `/brands/${b.Id}?tab=activity`, label: `Activity (${activity.length})` },
      ]} />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card title="Details and signals">
              <Editable label="Edit brand" view={
                <div className="space-y-5">
                  {b.Description && <p className="whitespace-pre-wrap text-sm text-ash-700">{b.Description}</p>}
                  <div>
                    <div className="mb-2 text-xs font-[450] text-ash-500">Why this brand, why now</div>
                    {signals.length ? <ul className="space-y-2">{signals.map((s, i) => (
                      <li key={i} className="flex gap-3 text-sm"><span className="shrink-0"><Badge tone="violet">{signalShort(s.signal)}</Badge></span>
                        <span className="text-ash-700">{s.text} {s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-ink-600 hover:underline">source<ExternalLink size={11} /></a> : <span className="text-xs text-amber-700">(no source)</span>}</span></li>))}</ul>
                      : <Empty>No signals yet. Add what makes this brand worth approaching now.</Empty>}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
                    <div><dt className="text-ash-500">Employees</dt><dd>{b.NumberOfEmployees ?? "–"}</dd></div>
                    <div><dt className="text-ash-500">Researched</dt><dd>{fmtDate(b.Last_Researched__c)}</dd></div>
                    <div><dt className="text-ash-500">Approved by</dt><dd>{b.Reviewed_By__c ?? "–"}</dd></div>
                  </dl>
                </div>}>
                <BrandFields b={b} settings={settings} statuses={acc.Research_Status__c} action={A.updateBrandAction} from={from} submit="Save changes" />
              </Editable>
            </Card>
            <Card title="Already in conversation" action={<Link href={`/brands/${b.Id}?tab=activity`} className="text-sm text-ink-700 hover:underline">All activity</Link>}>
              {conversations.length ? <ul className="space-y-2.5 text-sm">{conversations.map((c) => (
                <li key={c.contactId}><Link href={`/contacts/${c.contactId}`} className="font-[450] hover:text-ink-700">{c.contact}</Link>
                  <div className="text-ash-500">{c.rep ? `${c.rep === user.rep ? "You" : c.rep}, ` : ""}{c.client} · {fmtDate(c.date)} · {c.status}</div>
                  {c.rep && c.rep !== user.rep && <div className="text-xs text-ink-700">Ask {c.rep} for an intro before emailing.</div>}</li>))}</ul>
                : <Empty>Nobody at the agency has emailed anyone here yet.</Empty>}
            </Card>
            <Card title="What this brand wants" action={<Reveal label={<><Plus size={16} />Add</>}>
              <form action={A.addInsightAction} className="grid gap-2 p-1"><Hidden values={{ brandId: b.Id, from }} />
                <Field label="Regions they want" hint="Comma-separated, e.g. Turkey, Middle East"><Input name="regions" /></Field>
                <Field label="Sports"><Input name="sports" placeholder="e.g. Basketball…" /></Field>
                <Field label="Timing"><Input name="timing" placeholder="e.g. Next fiscal year…" /></Field>
                <Field label="In one sentence"><Input name="summary" placeholder="e.g. Wants Turkey, not Spain…" /></Field>
                <Field label="Their words (optional)"><Textarea name="quote" rows={2} /></Field>
                <div className="grid grid-cols-2 gap-2">
                  <Select name="contactId" placeholder="Who said it" options={contacts.map((c) => ({ value: c.Id, label: c.Name }))} />
                  <Select name="kind" defaultValue="Not now" options={["Interested", "Not now", "Not interested"]} /></div>
                <Select name="clientId" placeholder="While pitching (optional)" options={clients.map((c) => ({ value: c.Id, label: c.Name }))} />
                <Submit>Save</Submit></form></Reveal>}>
              {insights.length ? <ul className="space-y-3 text-sm">{insights.map((i) => (
                <li key={i.Id}>
                  <div className="font-[450] text-ash-800">{i.Summary__c ?? [i.Regions__c, i.Sports__c].filter(Boolean).join(" · ")}</div>
                  <div className="mt-1 flex flex-wrap gap-1">{i.Regions__c && <Badge tone="violet">Regions: {i.Regions__c}</Badge>}{i.Sports__c && <Badge tone="violet">Sports: {i.Sports__c}</Badge>}{i.Timing__c && <Badge>{i.Timing__c}</Badge>}</div>
                  {i.Quote__c && <blockquote className="mt-1 border-l-2 border-ash-200 pl-2 text-ash-600">“{i.Quote__c}”</blockquote>}
                  <div className="mt-1 text-xs text-ash-500">{i.Contact__r?.Name ?? "Someone"} · {fmtDate(i.Captured_On__c ?? i.CreatedDate)}{i.clientName ? ` · while pitching ${i.clientName}` : ""}{i.Added_By__c && <> · recorded by <PersonOrBot name={i.Added_By__c} /></>}</div>
                  <form action={A.deleteInsightAction}><Hidden values={{ id: i.Id, from }} /><ConfirmSubmit confirm="Remove this?" pendingText="Removing…">Remove</ConfirmSubmit></form>
                </li>))}</ul>
                : <Empty>Nothing yet. Captured automatically from replies (&quot;not Spain, we want Turkey&quot;), or add what you heard on a call.</Empty>}
            </Card>
          </div>
          <div className="space-y-6">
            <Card title="Decision-makers" action={<Link href={`/brands/${b.Id}?tab=people`} className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">Manage</Link>}>
              {contacts.length ? <ul className="space-y-3 text-sm">{contacts.map((c) => (
                <li key={c.Id}><Link href={`/contacts/${c.Id}`} className="font-[450] hover:text-ink-700">{c.Name}</Link>
                  <div className="text-ash-500">{c.Title ?? "—"}{!isDecisionMaker(c.Title, settings.decision_maker_titles) && <span className="ml-1 text-xs text-amber-700">(not a decision-maker)</span>}</div></li>))}</ul>
                : research.running ? <PeopleSearching /> : <Empty>No contacts yet. Use {researchLabel} above, <Link href={`/brands/${b.Id}?tab=people`} className="text-ink-600 hover:underline">add one</Link> or <Link href="/import" className="text-ink-600 hover:underline">import</Link>.</Empty>}
            </Card>
            <Card title="Outreach by client">
              {deals.length ? <ul className="space-y-3 text-sm">{deals.map((d) => (
                <li key={d.Id} className="rounded-lg border border-line bg-ash-50 p-3">
                  <div className="flex items-center justify-between gap-2"><Link href={`/deals/${d.Id}`} className="font-[450] hover:text-ink-700">{clientLabel(user, d)}</Link><Badge tone="indigo">{d.StageName}</Badge></div>
                  <div className="mt-0.5 text-ash-500">{d.Sales_Rep__c ? <><PersonLink name={d.Sales_Rep__c}>{d.Sales_Rep__c === user.rep ? "You" : d.Sales_Rep__c}</PersonLink> since {fmtDate(d.Started_On__c ?? d.CreatedDate)}</> : "No rep (released)"} · drafts: {d.Draft_Status__c ?? "–"}</div>
                  {(manager || (d.Sales_Rep__c && d.Sales_Rep__c === user.rep)) && <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {d.Sales_Rep__c && <form action={A.draftNowAction}><Hidden values={{ deal: d.Id, from }} /><Submit size="sm" variant="secondary" pendingText="Starting…">Draft emails now</Submit></form>}
                    {d.Sales_Rep__c && <form action={A.releaseAction}><Hidden values={{ deal: d.Id, from }} /><Submit size="sm" variant="ghost" pendingText="Releasing…">Release</Submit></form>}
                    {manager && <form action={A.reassignAction} className="flex items-center gap-1"><Hidden values={{ deal: d.Id, from }} />
                      <Select name="rep" required aria-label="Assign to" className="w-24! py-1! text-[13px]!" placeholder="Rep…" options={USERS.filter((u) => u.rep && u.rep !== d.Sales_Rep__c).map((u) => u.rep!)} />
                      <Submit size="sm" variant="ghost" pendingText="Assigning…">Assign</Submit></form>}
                  </div>}
                </li>))}</ul> : <Empty>Nobody is approaching {b.Name} yet.</Empty>}
              {b.Research_Status__c !== "Not a Fit" && (mineFirst.length ? (
                <form action={A.startOutreachAction} className="mt-4 space-y-2 border-t border-ash-100 pt-4"><Hidden values={{ id: b.Id, from }} />
                  <Field label="Start outreach for"><Select name="client" required defaultValue={mineFirst[0]?.Id} options={mineFirst.map((c) => ({ value: c.Id, label: `${c.Name}${c.Sales_Rep__c ? ` (${c.Sales_Rep__c})` : ""}` }))} /></Field>
                  {manager && <Field label="Rep"><Select name="rep" required placeholder="Who runs it" options={USERS.filter((u) => u.rep).map((u) => u.rep!)} /></Field>}
                  {(manager || user.rep) && <Submit pendingText="Starting…">Start outreach</Submit>}
                </form>) : <p className="mt-3 text-xs text-ash-500">Every active client is already approaching {b.Name}, or has a partner in its category.</p>)}
              {Object.entries(conflicts).filter(([, v]) => v).map(([cid, v]) => <p key={cid} className="mt-2 text-xs text-rose-700">{clients.find((c) => c.Id === cid)?.Name}: {v}</p>)}
            </Card>
            {history.length > 0 && <Card title="Ownership history"><ul className="space-y-1.5 text-sm text-ash-600">{history.map((x, i) => <li key={i}>{x.OldValue ?? "nobody"} → <span className="font-[450] text-ash-800">{x.NewValue ?? "nobody"}</span> <span className="text-ash-400">· {fmtDate(x.CreatedDate)}</span></li>)}</ul></Card>}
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
            {contacts.length ? <table className="w-full text-sm"><thead className="border-b border-line text-left text-sm text-ash-500 [&_th]:font-[450]"><tr><th className="px-5 py-2.5">Name</th><th className="px-5 py-2.5">Title</th><th className="px-5 py-2.5">Email</th><th className="px-5 py-2.5">Phone</th><th /></tr></thead>
              <tbody className="divide-y divide-line">{contacts.map((c) => (
                <tr key={c.Id}><td className="px-5 py-3"><Link href={`/contacts/${c.Id}`} className="font-[450] hover:text-ink-700">{c.Name}</Link>
                  {c.Added_By__c === "Research automation" && (() => { const src = c.Description?.match(/https?:\/\/\S+/)?.[0];
                    return <div className="mt-0.5"><Badge tone="violet">Found by research</Badge>{src && <a href={src} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-ink-600 hover:underline">source<ExternalLink size={10} /></a>}</div>; })()}</td>
                  <td className="px-5 py-3">{c.Title ?? "—"} {isDecisionMaker(c.Title, settings.decision_maker_titles) ? <Badge tone="green">Decision-maker</Badge> : null}</td>
                  <td className="px-5 py-3">{c.Email ? <a className="inline-flex items-center gap-1 text-ink-600 hover:underline" href={`mailto:${c.Email}`}><Mail size={13} />{c.Email}</a> : <span className="text-ash-400">— <span className="text-xs">add before outreach</span></span>}</td>
                  <td className="px-5 py-3">{c.Phone || c.MobilePhone ? <a className="inline-flex items-center gap-1" href={`tel:${c.Phone || c.MobilePhone}`}><Phone size={13} />{c.Phone || c.MobilePhone}</a> : "—"}</td>
                  <td className="px-5 py-3 text-right"><Link href={`/contacts/${c.Id}`} className="text-ink-600 hover:underline">Edit</Link></td></tr>))}</tbody></table>
              : !research.running && <div className="p-5"><Empty>No people yet. Use {researchLabel} to find decision-makers, add them here, or paste an export on <Link href="/import" className="text-ink-600 hover:underline">Import contacts</Link>.</Empty></div>}
            {research.running && <PeopleSearching />}
          </Card>
        </div>
      )}

      {tab === "deal" && (deals.length ? (
        <div className="space-y-6">{deals.map((d) => (
          <div key={d.Id} className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2" title={`${d.Name.replace(/ - .*$/, "")} · ${clientLabel(user, d)}`} action={<Link href={`/deals/${d.Id}`} className="rounded-md px-1.5 py-0.5 text-sm text-ash-600 transition-colors hover:bg-fill hover:text-ash-900">Full deal page</Link>}>
              <DealQuick dealId={d.Id} stage={d.StageName} from={from} />
              <p className="mt-3 text-sm text-ash-500">Rep <PersonLink name={d.Sales_Rep__c} /> · value {fmtMoney(d.Amount)} · close {fmtDate(d.CloseDate)} · next step: {d.NextStep ?? "–"}</p>
            </Card>
            <Card title="People on the deal"><DealPeople deal={d} contacts={contacts} from={from} /></Card>
          </div>))}</div>
      ) : <Empty>No deals yet. Start outreach for a client on the Overview tab.</Empty>)}

      {tab === "activity" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2" title="Timeline" pad={false}>
            {activity.length ? <ol className="divide-y divide-line">{activity.map((t) => {
              const s = statusOf(t), link = gmailLink(t.Gmail_Thread_Id__c);
              return (
                <li key={t.Id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-[450] text-ash-800">{t.Subject.replace(/^Note: /, "")}</span><Badge tone={s.tone}>{s.label}</Badge></div>
                  <div className="mt-0.5 text-xs text-ash-500">{fmtDate(t.CreatedDate)}{t.Who ? ` · ${t.Who.Name}` : ""}{t.Lead_Angle__c ? ` · opening: ${signalShort(t.Lead_Angle__c)}` : ""}
                    {link && <> · <a href={link} target="_blank" rel="noreferrer" className="text-ink-600 hover:underline">open in Gmail</a></>}</div>
                  {t.Description && <details className="mt-2 text-sm"><summary className="cursor-pointer text-ink-600">Show text</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-ash-100 p-3 font-sans text-ash-700">{t.Description}</pre></details>}
                </li>);
            })}</ol> : <div className="p-5"><Empty>Nothing yet.</Empty></div>}
          </Card>
          <div className="space-y-6">
            <Card title="Add a note">
              <form action={A.addNoteAction} className="space-y-3"><Hidden values={{ whatId: b.Id, from }} />
                <Textarea name="text" required placeholder="e.g. Met their CMO at a conference; follow up after the US launch…" />
                <Submit>Save note</Submit></form>
            </Card>
            <Card title="Add a task">
              <form action={A.createTaskAction} className="space-y-3"><Hidden values={{ whatId: deal?.Id ?? b.Id, from }} />
                <Input name="subject" required placeholder="e.g. Call Ana about the hospitality package…" />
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
      <Field label="Job title"><Input name="title" placeholder="e.g. Chief Marketing Officer…" /></Field>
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
