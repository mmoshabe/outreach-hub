import { optional } from "@/lib/config";
import { query } from "@/lib/salesforce";
import { OPEN_STAGES } from "@/lib/data";
import { listMembers, requireUser } from "@/lib/session";
import { addMemberAction, updateMemberAction } from "@/lib/actions";
import { ConfirmSubmit, Submit } from "@/components/client";
import { Badge, Field, Hidden, Input, Notice, PageHead, Select, Tabs, PersonLink } from "@/components/ui";
import { SETTINGS_TABS } from "../tabs";

export default async function Members({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  const me = await requireUser("manager");
  const [sp, members, deals, brands] = await Promise.all([
    searchParams, listMembers(),
    query<{ Sales_Rep__c: string | null; StageName: string }>("SELECT Sales_Rep__c, StageName FROM Opportunity WHERE Client__c != null AND Sales_Rep__c != null LIMIT 5000"),
    query<{ Sales_Rep__c: string | null }>("SELECT Sales_Rep__c FROM Account WHERE Sales_Rep__c != null LIMIT 5000"),
  ]);
  // Who has a Claude connector token (ids only; tokens are never read into the page).
  const connected = new Set((optional("MCP_TOKENS") ?? "").split(",").map((p) => p.trim().split(":")[0]).filter(Boolean));
  const count = (rows: { Sales_Rep__c: string | null }[], name: string) => rows.filter((r) => r.Sales_Rep__c === name).length;
  const sorted = [...members].sort((a, b) => Number(b.active) - Number(a.active) || (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "manager" ? -1 : 1));
  const from = "/settings/members";

  return (
    <>
      <PageHead title="Settings" sub="Who can use Outreach hub, and what they can do. Saved with the team settings in Salesforce." />
      <Tabs active="members" items={SETTINGS_TABS} />
      <Notice text={sp.notice} ok={sp.ok} />

      <form action={addMemberAction} className="mb-6 flex flex-wrap items-end gap-3 rounded-xl bg-ash-100 p-3">
        <Hidden values={{ from }} />
        <Field label="Name" className="min-w-56 flex-1"><Input name="name" required maxLength={40} placeholder="e.g. Jordan Lee…" autoComplete="off" /></Field>
        <Field label="Role" className="w-40"><Select name="role" defaultValue="rep" options={[{ value: "rep", label: "Rep" }, { value: "manager", label: "Manager" }]} /></Field>
        <Submit pendingText="Adding…">Add member</Submit>
      </form>

      <table className="w-full text-sm">
        <thead className="border-b border-line text-left text-ash-500 [&_th]:font-[450]">
          <tr><th className="py-2 pr-4">Member</th><th className="py-2 pr-4">Role</th><th className="py-2 pr-4 text-right">Brands</th><th className="py-2 pr-4 text-right">Open deals</th><th className="py-2 pr-4">Claude connector</th><th className="py-2" /></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sorted.map((m) => {
            const self = m.id === me.id;
            return (
              <tr key={m.id} className={m.active ? "" : "text-ash-400"}>
                <td className="py-2.5 pr-4">
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-[520] ${m.active ? "bg-tint text-ink-700" : "bg-fill text-ash-400"}`}>{m.name.slice(0, 1).toUpperCase()}</span>
                    <div><div className="font-[450] text-ash-900"><PersonLink name={m.name} className="!text-ash-900" />{self && <span className="font-normal text-ash-500"> (you)</span>}</div>
                      <div className="text-xs text-ash-500">{m.active ? "Can sign in" : "Deactivated"}</div></div>
                  </div>
                </td>
                <td className="py-2.5 pr-4">
                  {self || !m.active ? <Badge tone={m.role === "manager" ? "violet" : "grey"}>{m.role === "manager" ? "Manager" : "Rep"}</Badge> : (
                    <form action={updateMemberAction} className="flex items-center gap-1.5">
                      <Hidden values={{ id: m.id, from, role: m.role === "manager" ? "rep" : "manager" }} />
                      <Badge tone={m.role === "manager" ? "violet" : "grey"}>{m.role === "manager" ? "Manager" : "Rep"}</Badge>
                      <Submit variant="ghost" size="sm" pendingText="…">Make {m.role === "manager" ? "rep" : "manager"}</Submit>
                    </form>
                  )}
                </td>
                <td className="py-2.5 pr-4 text-right tabular-nums">{m.role === "rep" ? count(brands, m.name) : "–"}</td>
                <td className="py-2.5 pr-4 text-right tabular-nums">{m.role === "rep" ? count(deals.filter((d) => OPEN_STAGES.includes(d.StageName)), m.name) : "–"}</td>
                <td className="py-2.5 pr-4">{connected.has(m.id) ? <Badge tone="green">Token set</Badge> : <span className="text-xs text-ash-400">Not set up</span>}</td>
                <td className="py-2.5 text-right">
                  {!self && (
                    <form action={updateMemberAction}>
                      <Hidden values={{ id: m.id, from, active: m.active ? "0" : "1" }} />
                      {m.active ? <ConfirmSubmit confirm={`Deactivate ${m.name}?`} pendingText="Deactivating…">Deactivate</ConfirmSubmit>
                        : <Submit variant="secondary" size="sm" pendingText="Saving…">Reactivate</Submit>}
                    </form>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-6 space-y-1.5 text-sm text-ash-500">
        <p><span className="font-[450] text-ash-700">Names can&apos;t be changed later.</span> A rep&apos;s name is stored on their brands, deals and clients in Salesforce. Deactivating someone keeps that history and stops them signing in, or using the Claude connector.</p>
        <p><span className="font-[450] text-ash-700">Sign-in is a demo.</span> Anyone listed here can choose their name on the sign-in page. In a company rollout, sign-in comes from Microsoft or Google accounts instead.</p>
        <p><span className="font-[450] text-ash-700">Claude connector:</span> each member&apos;s token is set by an administrator in the hosting settings (MCP_TOKENS, as <code className="rounded bg-fill px-1">id:token</code>). Member ids: {sorted.filter((m) => m.active).map((m) => m.id).join(", ")}.</p>
      </div>
    </>
  );
}
