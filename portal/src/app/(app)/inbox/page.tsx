import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { inbox, listProposals, PROPOSAL, type Task } from "@/lib/data";
import { listMembers, requireUser } from "@/lib/session";
import * as A from "@/lib/actions";
import { Badge, Card, Empty, fmtDate, gmailLink, Hidden, Notice, PageHead, Select, signalShort, statusOf, Tabs, PersonLink } from "@/components/ui";
import { Submit } from "@/components/client";

const OUTCOMES = ["Interested", "Not now", "Declined", "Out of office", "Other"];

function EmailCard({ t, children }: { t: Task; children?: React.ReactNode }) {
  const s = statusOf(t), link = gmailLink(t.Gmail_Thread_Id__c);
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-[450] text-ash-900">{t.Who?.Name ?? "—"} <span className="font-normal text-ash-500">at</span> {t.Account ? <Link href={`/brands/${t.Account.Id}`} className="hover:text-ink-700">{t.Account.Name}</Link> : "—"}</div>
          <div className="text-sm text-ash-600">{t.Subject.replace(/^(Email draft ready in your mailbox|Sent|Replied \([^)]*\)): /, "")}</div>
          <div className="mt-0.5 text-xs text-ash-400">{fmtDate(t.CreatedDate)}{t.Lead_Angle__c ? ` · opening: ${signalShort(t.Lead_Angle__c)}` : ""}</div>
        </div>
        <div className="flex items-center gap-2">
          {t.Priority === "High" && t.Status !== "Completed" && <Badge tone="red">High priority</Badge>}
          <Badge tone={s.tone}>{s.label}</Badge>
          {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-xs font-[450] text-ash-900 shadow-control hover:bg-ash-50">Open in Gmail<ExternalLink size={12} /></a>}
        </div>
      </div>
      {t.Description && <details className="mt-2 text-sm"><summary className="cursor-pointer text-ink-600">Read</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-ash-100 p-3 font-sans text-ash-700">{t.Description}</pre></details>}
      {children && <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}

export default async function Inbox({ searchParams }: { searchParams: Promise<{ tab?: string; notice?: string; ok?: string }> }) {
  const user = await requireUser();
  const USERS = await listMembers(); // includes deactivated members, for "Asked by"
  const sp = await searchParams;
  const [{ emails, followups, fixes }, proposals] = await Promise.all([inbox(user), listProposals(user)]);
  const drafts = emails.filter((t) => t.Outreach_Status__c === "Drafted");
  const waiting = emails.filter((t) => t.Outreach_Status__c === "Sent");
  const replies = emails.filter((t) => t.Outreach_Status__c === "Replied");
  const openFollow = followups.filter((t) => t.Status !== "Completed");
  const tab = sp.tab ?? (openFollow.length ? "followup" : "drafts");
  const from = `/inbox?tab=${tab}`;
  const list = (rows: Task[], empty: string, extra?: (t: Task) => React.ReactNode) => rows.length
    ? <ul className="divide-y divide-line">{rows.map((t) => <EmailCard key={t.Id} t={t}>{extra?.(t)}</EmailCard>)}</ul>
    : <div className="p-5"><Empty>{empty}</Empty></div>;
  return (
    <>
      <PageHead title="Outreach inbox" sub="Every first email and reply, in one place. Drafts are written for you and wait in your mailbox: nothing is sent until you send it.">
        <form action={A.runWorkflowAction}><Hidden values={{ workflow: "replies", from }} /><Submit variant="secondary" pendingText="Checking…">Check mailboxes now</Submit></form>
      </PageHead>
      <Notice text={sp.notice} ok={sp.ok} />
      {proposals.length > 0 && <Card className="mb-6" title={`Waiting for your approval (${proposals.length})`} pad={false}>
        <ul className="divide-y divide-line">{proposals.map(({ task: t, p }) => (
          <li key={t.Id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
            <div className="min-w-0 max-w-2xl">
              <div className="font-[450] text-ash-900"><Badge tone="violet">From Claude</Badge> <span className="ml-1">{t.Subject.replace(PROPOSAL, "").replace(/^./, (c) => c.toUpperCase())}</span></div>
              <p className="mt-1 text-sm text-ash-600">{p!.why}</p>
              <div className="mt-1 text-xs text-ash-400">Asked by <PersonLink name={USERS.find((u) => u.id === p!.by)?.name}>{USERS.find((u) => u.id === p!.by)?.name ?? p!.by}</PersonLink> · {fmtDate(t.CreatedDate)}{t.Account ? <> · <Link href={`/brands/${t.Account.Id}`} className="hover:text-ink-700">{t.Account.Name}</Link></> : null}</div>
            </div>
            <div className="flex gap-2">
              <form action={A.decideProposalAction}><Hidden values={{ id: t.Id, decision: "approve", from }} /><Submit pendingText="Approving…">Approve</Submit></form>
              <form action={A.decideProposalAction}><Hidden values={{ id: t.Id, decision: "reject", from }} /><Submit variant="ghost" pendingText="…">Reject</Submit></form>
            </div>
          </li>))}</ul>
      </Card>}
      <Tabs active={tab} items={[
        { key: "followup", href: "/inbox?tab=followup", label: `Follow up (${openFollow.length})` },
        { key: "drafts", href: "/inbox?tab=drafts", label: `Drafts to send (${drafts.length})` },
        { key: "waiting", href: "/inbox?tab=waiting", label: `Waiting for reply (${waiting.length})` },
        { key: "replies", href: "/inbox?tab=replies", label: `Replies (${replies.length})` },
        { key: "fix", href: "/inbox?tab=fix", label: `Needs fixing (${fixes.length})` },
      ]} />
      <Card pad={false}>
        {tab === "followup" && list(openFollow, "No replies waiting for you.", (t) => (
          <form action={A.completeTaskAction}><Hidden values={{ id: t.Id, done: "1", from }} /><Submit variant="secondary" pendingText="…">Mark done</Submit></form>))}
        {tab === "drafts" && list(drafts, "No drafts waiting. Claim a brand to get first emails written.", () => (
          <span className="text-xs text-ash-500">Open it in Gmail, edit if you like, and press Send. This page updates within 10 minutes of sending.</span>))}
        {tab === "waiting" && list(waiting, "Nothing sent yet.")}
        {tab === "replies" && list(replies, "No replies yet.", (t) => (
          <form action={A.setOutcomeAction} className="flex items-center gap-2"><Hidden values={{ id: t.Id, from }} />
            <span className="text-xs text-ash-500">AI read it as <b>{t.Reply_Outcome__c}</b>. Wrong?</span>
            <Select name="outcome" defaultValue={t.Reply_Outcome__c ?? ""} options={OUTCOMES} className="!w-40 !py-1.5" />
            <Submit variant="secondary" pendingText="…">Correct</Submit></form>))}
        {tab === "fix" && list(fixes, "Nothing to fix: every draft passed the checks.", (t) => (<>
          <form action={A.redraftAction}><Hidden values={{ id: t.Id, from }} /><Submit pendingText="Requesting…">Write a new draft</Submit></form>
          <form action={A.completeTaskAction}><Hidden values={{ id: t.Id, done: "1", from }} /><Submit variant="ghost" pendingText="…">Dismiss</Submit></form></>))}
      </Card>
    </>
  );
}
