import Link from "next/link";
import type { Deal } from "@/lib/data";
import * as A from "@/lib/actions";
import { Empty, Field, Hidden, Input, Select } from "@/components/ui";
import { Reveal, Submit } from "@/components/client";

const ROLES = ["Decision Maker", "Economic Buyer", "Influencer", "Evaluator", "Technical Buyer", "Business User", "Executive Sponsor", "Other"];

/** People on a deal: pick someone already saved on the brand, or add a new person to the brand and the deal at once. */
export function DealPeople({ deal, contacts, from }: { deal: Deal; contacts: { Id: string; Name: string; Title: string | null }[]; from: string }) {
  const roles = deal.OpportunityContactRoles?.records ?? [];
  const free = contacts.filter((c) => !roles.some((r) => r.ContactId === c.Id));
  return (
    <div className="space-y-4">
      {roles.length ? (
        <ul className="divide-y divide-line text-sm">
          {roles.map((r) => (
            <li key={r.Id} className="flex items-center justify-between gap-2 py-2 first:pt-0">
              <span className="min-w-0"><Link href={`/contacts/${r.ContactId}`} className="font-[450] hover:text-ink-700">{r.Contact.Name}</Link>
                <span className="block truncate text-xs text-ash-500">{[r.Role, r.Contact.Title].filter(Boolean).join(" · ") || "–"}</span></span>
              <form action={A.removeRoleAction}><Hidden values={{ roleId: r.Id, dealId: deal.Id, from }} /><Submit variant="ghost" size="sm" pendingText="…">Remove</Submit></form>
            </li>
          ))}
        </ul>
      ) : <Empty>Nobody on this deal yet. Drafting adds each person it writes to; you can also add people here.</Empty>}

      {free.length > 0 && (
        <form action={A.addRoleAction} className="flex flex-wrap items-center gap-2">
          <Hidden values={{ id: deal.Id, from }} />
          <Select name="contactId" required aria-label="Person" placeholder="Pick a person…" className="min-w-0 flex-1" options={free.map((c) => ({ value: c.Id, label: `${c.Name}${c.Title ? `, ${c.Title}` : ""}` }))} />
          <Select name="role" aria-label="Role on the deal" defaultValue="Decision Maker" className="w-40" options={ROLES} />
          <Submit variant="secondary" pendingText="Adding…">Add</Submit>
        </form>
      )}

      <Reveal label={free.length ? "New person" : "Add a person"} className="space-y-3 rounded-lg bg-ash-50 p-3">
        <p className="text-xs text-ash-500">Saved as a contact at {deal.Account?.Name ?? "this brand"} and added to this deal.</p>
        <form action={A.newPersonOnDealAction} className="grid gap-3 sm:grid-cols-2">
          <Hidden values={{ id: deal.Id, from }} />
          <Field label="First name"><Input name="first" autoComplete="off" /></Field>
          <Field label="Last name"><Input name="last" required autoComplete="off" /></Field>
          <Field label="Job title"><Input name="title" placeholder="e.g. Chief Marketing Officer…" autoComplete="off" /></Field>
          <Field label="Email"><Input name="email" type="email" spellCheck={false} autoComplete="off" /></Field>
          <Field label="Role on the deal" className="sm:col-span-2"><Select name="role" defaultValue="Decision Maker" options={ROLES} /></Field>
          <div className="sm:col-span-2"><Submit pendingText="Adding…">Add to deal</Submit></div>
        </form>
      </Reveal>
    </div>
  );
}
