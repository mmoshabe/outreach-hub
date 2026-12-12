import type { Contact } from "@/lib/data";
import { Field, Hidden, Input, Select, Textarea } from "@/components/ui";
import { Submit } from "@/components/client";

export function ContactFields({ c, brands, action, from, submit, brandId }: { c?: Contact; brands: { Id: string; Name: string }[]; action: (f: FormData) => Promise<void>; from: string; submit: string; brandId?: string }) {
  return (
    <form action={action} className="space-y-4">
      <Hidden values={{ id: c?.Id, from }} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="First name"><Input name="first" defaultValue={c?.FirstName ?? ""} /></Field>
        <Field label="Last name"><Input name="last" required defaultValue={c?.LastName ?? ""} /></Field>
        <Field label="Job title" hint="Decision-makers (by the team's title list) get first emails."><Input name="title" defaultValue={c?.Title ?? ""} /></Field>
        <Field label="Brand"><Select name="accountId" required defaultValue={c?.AccountId ?? brandId ?? ""} placeholder="Pick a brand" options={brands.map((b) => ({ value: b.Id, label: b.Name }))} /></Field>
        <Field label="Email" hint="Each email address can belong to one person only."><Input name="email" type="email" defaultValue={c?.Email ?? ""} /></Field>
        <Field label="Phone"><Input name="phone" defaultValue={c?.Phone ?? ""} /></Field>
        <Field label="Mobile"><Input name="mobile" defaultValue={c?.MobilePhone ?? ""} /></Field>
      </div>
      <Field label="Notes about this person"><Textarea name="description" defaultValue={c?.Description ?? ""} rows={3} /></Field>
      <Submit>{submit}</Submit>
    </form>
  );
}
