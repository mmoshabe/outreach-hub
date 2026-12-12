import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/settings";
import { saveSettingsAction } from "@/lib/actions";
import { Badge, Card, Field, fmtDate, Hidden, Input, Notice, PageHead, Textarea } from "@/components/ui";
import { SignalDefEditor, Submit } from "@/components/client";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const [sp, s] = await Promise.all([searchParams, loadSettings()]);
  const manager = user.role === "manager";
  const sig = Object.entries(s.signals).map(([key, v]) => ({ key, label: v.label, weight: v.weight }));
  if (!manager) return (
    <>
      <PageHead title="Targeting criteria" sub="The team's shared definition of a good prospect. A manager can change it." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Signals and weights"><ul className="space-y-2 text-sm">{sig.map((x) => <li key={x.key} className="flex justify-between gap-3"><span>{x.label}</span><Badge tone="violet">+{x.weight}</Badge></li>)}</ul>
          <p className="mt-3 text-sm text-slate-500">Brands scoring {s.shortlist_min_score} or more are shortlisted.</p></Card>
        <Card title="Decision-maker titles"><div className="flex flex-wrap gap-1.5">{s.decision_maker_titles.map((t) => <span key={t} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs">{t}</span>)}</div></Card>
        <Card title="What we offer" className="lg:col-span-2"><p className="text-sm text-slate-700">{s.property.summary}</p><p className="mt-2 text-sm text-slate-500">The ask in every first email: {s.property.ask}.</p></Card>
      </div>
    </>
  );
  return (
    <>
      <PageHead title="Settings" sub={<>One set of criteria for the whole team, used by discovery, imports and drafting from their next run. {s._updatedAt && <>Last saved by {s._updatedBy ?? "—"} on {fmtDate(s._updatedAt)}.</>}</>} />
      <Notice text={sp.notice} ok={sp.ok} />
      <form action={saveSettingsAction} className="space-y-6"><Hidden values={{ from: "/settings" }} />
        <Card title="Signals: what makes a brand worth approaching now">
          <p className="mb-4 text-sm text-slate-500">Discovery searches for these; a brand&apos;s score is the total weight of the different signals it shows.</p>
          <SignalDefEditor initial={sig} />
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field label="Shortlist score" hint="Brands at or above this score count as shortlisted."><Input name="min_score" type="number" min={0} max={50} defaultValue={s.shortlist_min_score} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700"><input type="checkbox" name="rescore" value="1" defaultChecked className="accent-indigo-600" />Re-score every brand with the new weights when I save</label>
          </div>
        </Card>
        <Card title="Who counts as a decision-maker">
          <Field label="Job titles, one per line" hint="A contact is kept if their title contains one of these (single words match whole words: 'cmo' does not match 'cmos')."><Textarea name="titles" rows={8} defaultValue={s.decision_maker_titles.join("\n")} /></Field>
        </Card>
        <Card title={`What we offer: ${s.property.name}`}>
          <div className="space-y-4">
            <Field label="Pitch" hint="Claude uses this to connect each brand to something the property offers."><Textarea name="summary" rows={3} defaultValue={s.property.summary} /></Field>
            <Field label="The ask in every first email"><Input name="ask" defaultValue={s.property.ask} /></Field>
            <Field label="Existing partner categories" hint="Comma-separated. Brands in these industries are flagged as conflicts and can't be claimed."><Input name="partners" defaultValue={s.property.existing_partner_categories.join(", ")} /></Field>
          </div>
        </Card>
        <Card title="Automation limits">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Brands per discovery run" hint="1–10. More brands, more AI cost."><Input name="brands" type="number" min={1} max={10} defaultValue={s.discovery.brands} /></Field>
            <Field label="Web searches per run" hint="1–20, at $0.01 each plus AI usage."><Input name="searches" type="number" min={1} max={20} defaultValue={s.discovery.max_searches} /></Field>
            <Field label="Drafts per 5-minute run" hint="1–10."><Input name="drafts" type="number" min={1} max={10} defaultValue={s.drafts_per_run} /></Field>
          </div>
        </Card>
        <div className="sticky bottom-4 flex justify-end"><Submit>Save settings</Submit></div>
      </form>
    </>
  );
}
