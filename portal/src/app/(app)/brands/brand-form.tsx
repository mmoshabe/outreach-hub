import type { Brand } from "@/lib/data";
import type { Settings } from "@/lib/settings";
import { parseSignals } from "@/lib/rules";
import { Field, Hidden, Input, Select, Textarea } from "@/components/ui";
import { SignalEditor, Submit } from "@/components/client";

export const INDUSTRIES = ["Fintech", "Payments", "Banking", "Insurance", "Crypto", "Consumer technology", "Software", "AI", "Telecommunications",
  "Automotive", "Electric vehicles", "Travel", "Hospitality", "Food and beverage", "Beverages", "Retail", "E-commerce", "Fashion", "Beauty",
  "Health and wellness", "Fitness", "Gaming", "Media and entertainment", "Streaming", "Energy", "Logistics", "Real estate", "Education"];

export function BrandFields({ b, settings, statuses, action, from, submit }: { b?: Brand; settings: Settings; statuses?: string[]; action: (f: FormData) => Promise<void>; from: string; submit: string }) {
  const types = Object.entries(settings.signals).map(([key, v]) => ({ key, label: v.label, weight: v.weight }));
  return (
    <form action={action} className="space-y-6">
      <Hidden values={{ id: b?.Id, from }} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Brand name"><Input name="name" required defaultValue={b?.Name} placeholder="e.g. Lumio Pay" /></Field>
        <Field label="Website" hint="Used to match contacts to the brand and to stop duplicates."><Input name="website" defaultValue={b?.Website_Domain__c ?? ""} placeholder="lumiopay.com" /></Field>
        <Field label="Industry" hint="Checked against the property's existing partner categories.">
          <Input name="industry" list="industries" defaultValue={b?.Industry ?? ""} placeholder="e.g. Payments" />
          <datalist id="industries">{INDUSTRIES.map((i) => <option key={i} value={i} />)}</datalist>
        </Field>
        <Field label="Employees"><Input name="employees" type="number" min={0} defaultValue={b?.NumberOfEmployees ?? ""} /></Field>
        <Field label="Head office city"><Input name="city" defaultValue={b?.BillingCity ?? ""} /></Field>
        <Field label="Head office country"><Input name="country" defaultValue={b?.BillingCountry ?? ""} /></Field>
        {statuses && <Field label="Research status"><Select name="status" defaultValue={b?.Research_Status__c ?? ""} placeholder="—" options={statuses} /></Field>}
      </div>
      <Field label="About the brand"><Textarea name="description" defaultValue={b?.Description ?? ""} rows={3} /></Field>
      <div>
        <div className="mb-2 text-sm font-medium text-slate-700">Signals: why this brand, why now</div>
        <p className="mb-3 text-xs text-slate-500">The score is the total weight of the different signal types. Add a source link to every signal: drafts only use facts on the record.</p>
        <SignalEditor initial={parseSignals(b?.Prospect_Signals__c).map((s) => ({ ...s, url: s.url ?? "" }))} types={types} />
      </div>
      <Submit>{submit}</Submit>
    </form>
  );
}
