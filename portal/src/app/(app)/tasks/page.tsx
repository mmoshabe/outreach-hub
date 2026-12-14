import Link from "next/link";
import { myTasks } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { query, soqlString } from "@/lib/salesforce";
import * as A from "@/lib/actions";
import { Badge, Card, Empty, Field, fmtDate, Hidden, Input, Notice, PageHead, Select, statusOf, Tabs, Textarea, PersonOrBot } from "@/components/ui";
import { ConfirmSubmit, Reveal, Submit } from "@/components/client";

export default async function Tasks({ searchParams }: { searchParams: Promise<{ show?: string; notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const show = sp.show === "done" ? "done" : "open";
  const [tasks, brands] = await Promise.all([myTasks(user, show),
    query<{ Id: string; Name: string }>(`SELECT Id, Name FROM Account WHERE Prospect_Score__c != null${user.rep ? ` AND Sales_Rep__c = ${soqlString(user.rep)}` : ""} ORDER BY Name LIMIT 500`)]);
  const from = `/tasks?show=${show}`;
  const today = new Date().toISOString().slice(0, 10);
  const groups = show === "done" ? [{ title: "Done", rows: tasks }] : [
    { title: "Overdue", rows: tasks.filter((t) => t.ActivityDate && t.ActivityDate < today) },
    { title: "Today", rows: tasks.filter((t) => t.ActivityDate === today) },
    { title: "Coming up", rows: tasks.filter((t) => t.ActivityDate && t.ActivityDate > today) },
    { title: "No date", rows: tasks.filter((t) => !t.ActivityDate) },
  ].filter((g) => g.rows.length);
  return (
    <>
      <PageHead title="Tasks" sub={user.role === "manager" ? "Everyone's tasks." : "Your to-dos: follow-ups from replies, drafts to fix, and anything you add."}>
        <Reveal label="+ New task">
          <form action={A.createTaskAction} className="grid w-[min(36rem,90vw)] gap-3 rounded-[14px] bg-white/95 p-4 shadow-pop backdrop-blur-xl md:grid-cols-2"><Hidden values={{ from }} />
            <Field label="Task" className="md:col-span-2"><Input name="subject" required placeholder="e.g. Send Kairo the hospitality deck…" /></Field>
            <Field label="Due"><Input name="due" type="date" /></Field>
            <Field label="Priority"><Select name="priority" defaultValue="Normal" options={["High", "Normal", "Low"]} /></Field>
            <Field label="Brand" className="md:col-span-2"><Select name="whatId" placeholder="None" options={brands.map((b) => ({ value: b.Id, label: b.Name }))} /></Field>
            <Field label="Details" className="md:col-span-2"><Textarea name="description" rows={2} /></Field>
            <div><Submit>Add task</Submit></div>
          </form>
        </Reveal>
      </PageHead>
      <Notice text={sp.notice} ok={sp.ok} />
      <Tabs active={show} items={[{ key: "open", href: "/tasks", label: "To do" }, { key: "done", href: "/tasks?show=done", label: "Done" }]} />
      {groups.length ? <div className="space-y-6">{groups.map((g) => (
        <Card key={g.title} title={<span>{g.title} <span className="font-normal text-ash-400">({g.rows.length})</span></span>} pad={false}>
          <ul className="divide-y divide-line">{g.rows.map((t) => {
            const s = statusOf(t);
            return (
              <li key={t.Id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <form action={A.completeTaskAction}><Hidden values={{ id: t.Id, done: show === "done" ? "0" : "1", from }} />
                  <button className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${show === "done" ? "border-ink-500 bg-ink-500 text-white" : "border-ash-300 hover:border-ink-500 hover:bg-ink-50"}`} title={show === "done" ? "Reopen" : "Mark done"}>{show === "done" ? "✓" : ""}</button></form>
                <div className="min-w-0 flex-1">
                  <div className={`text-sm font-[450] ${show === "done" ? "text-ash-400 line-through" : "text-ash-800"}`}>{t.Subject}</div>
                  <div className="text-xs text-ash-500">{t.Account ? <Link href={`/brands/${t.Account.Id}`} className="hover:underline">{t.Account.Name}</Link> : t.What?.Name ?? "—"}{t.Who ? ` · ${t.Who.Name}` : ""}{t.ActivityDate ? ` · due ${fmtDate(t.ActivityDate)}` : ""} · added {fmtDate(t.CreatedDate)}{t.Added_By__c && <> by <PersonOrBot name={t.Added_By__c} /></>}{t.Changed_By__c && t.Changed_By__c !== t.Added_By__c && <> · last changed by <PersonOrBot name={t.Changed_By__c} /></>}{user.role === "manager" && t.Account?.Sales_Rep__c ? ` · ${t.Account.Sales_Rep__c}` : ""}</div>
                  {t.Description && <details className="mt-1 text-sm"><summary className="cursor-pointer text-xs text-ink-600">Details</summary><pre className="mt-1 whitespace-pre-wrap rounded-lg bg-ash-100 p-3 font-sans text-ash-700">{t.Description}</pre></details>}
                </div>
                {t.Priority === "High" && <Badge tone="red">High</Badge>}
                <Badge tone={s.tone}>{s.label}</Badge>
                {!t.Outreach_Status__c && <form action={A.deleteTaskAction}><Hidden values={{ id: t.Id, from }} /><ConfirmSubmit confirm="Delete?">Delete</ConfirmSubmit></form>}
              </li>);
          })}</ul>
        </Card>))}</div> : <Empty>{show === "done" ? "Nothing done yet." : "You're all caught up."}</Empty>}
    </>
  );
}
