import Link from "next/link";
import type { ReactNode } from "react";
import type { Signal } from "@/lib/data";

export function Notice({ text, ok }: { text?: string; ok?: string }) {
  if (!text) return null;
  const good = ok === "1";
  return (
    <div role="status" className={`mb-6 rounded-lg border px-4 py-3 text-sm ${good ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
      {good ? "✓ " : ""}{text}
    </div>
  );
}

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200", amber: "bg-amber-50 text-amber-800 ring-amber-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200", grey: "bg-slate-100 text-slate-700 ring-slate-200",
  red: "bg-rose-50 text-rose-800 ring-rose-200", violet: "bg-violet-50 text-violet-800 ring-violet-200",
};
export function Badge({ children, tone = "grey" }: { children: ReactNode; tone?: keyof typeof TONES }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>{children}</span>;
}

export const SIGNAL_LABELS: Record<string, string> = {
  us_expansion: "US expansion", ipo: "Going public", funding: "Raised money", growth: "Fast growth", marketing_push: "Marketing push",
};

export function SignalList({ signals }: { signals: Signal[] }) {
  return (
    <ul className="space-y-2">
      {signals.map((s, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <span className="shrink-0"><Badge tone="violet">{SIGNAL_LABELS[s.signal] ?? s.signal}</Badge></span>
          <span className="text-slate-700">
            {s.text}{" "}
            {s.url && <a href={s.url} target="_blank" rel="noreferrer" className="text-indigo-600 underline-offset-2 hover:underline">source ↗</a>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Score({ value }: { value: number | null }) {
  const v = value ?? 0;
  const tone = v >= 7 ? "bg-emerald-600" : v >= 5 ? "bg-amber-500" : "bg-slate-400";
  return <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold text-white ${tone}`}>{value ?? "–"}</span>;
}

export function Card({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      {(title || action) && <div className="mb-4 flex items-center justify-between gap-4">{title && <h2 className="font-semibold text-slate-900">{title}</h2>}{action}</div>}
      {children}
    </section>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>{sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}</div>
      {children}
    </div>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
      {items.map((t) => (
        <Link key={t.key} href={t.href} className={`rounded-md px-3 py-1.5 ${t.key === active ? "bg-white font-medium text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{t.label}</Link>
      ))}
    </div>
  );
}

export const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–");

export function statusOf(t: { Outreach_Status__c: string | null; Reply_Outcome__c: string | null; Subject: string; Status: string }) {
  if (t.Outreach_Status__c === "Replied") return { label: `Replied: ${t.Reply_Outcome__c ?? "?"}`, tone: t.Reply_Outcome__c === "Interested" ? "green" : "blue" } as const;
  if (t.Outreach_Status__c === "Sent") return { label: "Sent, waiting", tone: "grey" } as const;
  if (t.Outreach_Status__c === "Drafted") return { label: "Draft in mailbox", tone: "amber" } as const;
  if (t.Subject.startsWith("Reply from")) return { label: t.Status === "Completed" ? "Follow-up done" : "Follow up", tone: t.Status === "Completed" ? "grey" : "green" } as const;
  if (/failed its checks|not possible/.test(t.Subject)) return { label: "Needs fix", tone: "red" } as const;
  return { label: t.Status, tone: "grey" } as const;
}
