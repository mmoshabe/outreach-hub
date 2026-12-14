import type { Client } from "@/lib/data";
import { Field, Hidden, Input, Select, Textarea } from "@/components/ui";
import { Submit } from "@/components/client";

export function ClientFields({ c, reps, action, from, submit }: { c?: Client; reps: string[]; action: (f: FormData) => Promise<void>; from: string; submit: string }) {
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2"><Hidden values={{ id: c?.Id ?? "", from }} />
      <Field label="Client name"><Input name="name" required defaultValue={c?.Name} placeholder="e.g. Anatolia SK…" /></Field>
      <Field label="Rep" hint="Who runs outreach for this client."><Select name="rep" defaultValue={c?.Sales_Rep__c ?? ""} placeholder="Nobody yet" options={c?.Sales_Rep__c && !reps.includes(c.Sales_Rep__c) ? [...reps, c.Sales_Rep__c] : reps} /></Field>
      <Field label="Sport"><Input name="sport" defaultValue={c?.Sport__c ?? ""} placeholder="e.g. Football…" /></Field>
      <Field label="Region" hint="Where it plays and is followed. Brands that said they want this region appear in the Go back to list."><Input name="region" defaultValue={c?.Region__c ?? ""} placeholder="e.g. Turkey, Europe…" /></Field>
      <Field label="Pitch" hint="What the client offers sponsors. Drafts may say nothing about the client beyond this." className="md:col-span-2"><Textarea name="pitch" required rows={4} defaultValue={c?.Pitch__c ?? ""} /></Field>
      <Field label="The ask in every first email"><Input name="ask" defaultValue={c?.Ask__c ?? "a 20-minute introductory call"} /></Field>
      <Field label="Existing partner categories" hint="Comma-separated. Brands in these industries can't be pitched for this client."><Input name="categories" defaultValue={c?.Partner_Categories__c ?? ""} placeholder="e.g. airline, beer…" /></Field>
      <label className="flex items-start gap-2 text-sm md:col-span-2"><input type="checkbox" name="confidential" value="1" defaultChecked={c?.Confidential__c} className="mt-0.5 accent-ash-900" />
        <span><span className="font-[450]">Confidential</span><span className="block text-ash-500">Other reps see only that the agency is in contact with a person, and who to ask, never this client&apos;s name or details.</span></span></label>
      <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="hidden" name="active" value="0" /><input type="checkbox" name="active" value="1" defaultChecked={c ? c.Active__c : true} className="accent-ash-900" />Active (outreach is running)</label>
      <div className="md:col-span-2"><Submit>{submit}</Submit></div>
    </form>
  );
}
