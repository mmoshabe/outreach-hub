import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone } from "lucide-react";
import { getContact } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { query } from "@/lib/salesforce";
import { isDecisionMaker } from "@/lib/rules";
import { loadSettings } from "@/lib/settings";
import * as A from "@/lib/actions";
import { Badge, Card, Empty, fmtDate, gmailLink, Hidden, Notice, PageHead, signalShort, statusOf, Textarea } from "@/components/ui";
import { ConfirmSubmit, Editable, Submit } from "@/components/client";
import { ContactFields } from "../contact-form";

export default async function ContactPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; ok?: string }> }) {
  await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [found, settings, brands] = await Promise.all([getContact(id), loadSettings(),
    query<{ Id: string; Name: string }>("SELECT Id, Name FROM Account WHERE Prospect_Score__c != null ORDER BY Name LIMIT 2000")]);
  if (!found) notFound();
  const { contact: c, tasks } = found;
  const from = `/contacts/${c.Id}`;
  return (
    <>
      <PageHead back={{ href: "/contacts", label: "Contacts" }} title={c.Name}
        sub={<span className="flex flex-wrap items-center gap-2">{c.Title ?? "No title"}{c.Account && <>at <Link href={`/brands/${c.Account.Id}`} className="text-indigo-600 hover:underline">{c.Account.Name}</Link></>}{isDecisionMaker(c.Title, settings.decision_maker_titles) ? <Badge tone="green">Decision-maker</Badge> : <Badge tone="amber">Not a decision-maker</Badge>}</span>} />
      <Notice text={sp.notice} ok={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Details">
            <Editable label="Edit contact" view={
              <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
                <div><dt className="text-slate-500">Email</dt><dd>{c.Email ? <a className="inline-flex items-center gap-1 text-indigo-600 hover:underline" href={`mailto:${c.Email}`}><Mail size={13} />{c.Email}</a> : "—"}</dd></div>
                <div><dt className="text-slate-500">Phone</dt><dd>{c.Phone ? <a className="inline-flex items-center gap-1" href={`tel:${c.Phone}`}><Phone size={13} />{c.Phone}</a> : "—"}</dd></div>
                <div><dt className="text-slate-500">Mobile</dt><dd>{c.MobilePhone ?? "—"}</dd></div>
                <div><dt className="text-slate-500">Brand owner</dt><dd>{c.Account?.Sales_Rep__c ?? "Nobody yet"}</dd></div>
                {c.Description && <div className="md:col-span-2"><dt className="text-slate-500">Notes</dt><dd className="whitespace-pre-wrap">{c.Description}</dd></div>}
              </dl>}>
              <ContactFields c={c} brands={brands} action={A.updateContactAction} from={from} submit="Save contact" />
            </Editable>
          </Card>
          <Card title="Emails and activity" pad={false}>
            {tasks.length ? <ol className="divide-y divide-slate-100">{tasks.map((t) => {
              const s = statusOf(t), link = gmailLink(t.Gmail_Thread_Id__c);
              return <li key={t.Id} className="px-5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{t.Subject.replace(/^Note: /, "")}</span><Badge tone={s.tone}>{s.label}</Badge></div>
                <div className="text-xs text-slate-500">{fmtDate(t.CreatedDate)}{t.Lead_Angle__c ? ` · opening: ${signalShort(t.Lead_Angle__c)}` : ""}{link && <> · <a className="text-indigo-600 hover:underline" href={link} target="_blank" rel="noreferrer">open in Gmail</a></>}</div>
                {t.Description && <details className="mt-2 text-sm"><summary className="cursor-pointer text-indigo-600">Show text</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-slate-700">{t.Description}</pre></details>}
              </li>;
            })}</ol> : <div className="p-5"><Empty>No emails or notes yet.</Empty></div>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Add a note">
            <form action={A.addNoteAction} className="space-y-3"><Hidden values={{ whoId: c.Id, whatId: c.AccountId, from }} />
              <Textarea name="text" required placeholder="e.g. Prefers calls after 3pm; back from leave on the 20th." /><Submit>Save note</Submit></form>
          </Card>
          <Card title="Remove">
            <p className="mb-3 text-sm text-slate-500">Deleting removes the person from Salesforce (recoverable for 15 days from the recycle bin).</p>
            <form action={A.deleteContactAction}><Hidden values={{ id: c.Id, from, after: c.Account ? `/brands/${c.Account.Id}?tab=people` : "/contacts" }} /><ConfirmSubmit confirm="Delete this contact?">Delete contact</ConfirmSubmit></form>
          </Card>
        </div>
      </div>
    </>
  );
}
