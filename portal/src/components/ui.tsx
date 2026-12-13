import Link from "next/link";
import type { ReactNode } from "react";
import type { Task } from "@/lib/data";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Notice({ text, ok }: { text?: string; ok?: string }) {
  if (!text) return null;
  const good = ok === "1";
  return (
    <div role="status" aria-live="polite" className={cx("mb-5 flex items-start gap-2 rounded-lg border px-4 py-3 text-sm",
      good ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-300 bg-amber-50 text-amber-900")}>
      <span aria-hidden>{good ? "✓" : "!"}</span><span>{text}</span>
    </div>
  );
}

const TONES = {
  green: "bg-turf-50 text-turf-800 ring-turf-200", amber: "bg-amber-50 text-amber-900 ring-amber-200",
  blue: "bg-sky-50 text-sky-900 ring-sky-200", grey: "bg-ash-100 text-ash-700 ring-ash-200",
  red: "bg-rose-50 text-rose-800 ring-rose-200", violet: "bg-violet-50 text-violet-800 ring-violet-200",
  indigo: "bg-white text-ash-800 ring-ash-300",
};
export type Tone = keyof typeof TONES;
export function Badge({ children, tone = "grey", title }: { children: ReactNode; tone?: Tone; title?: string }) {
  return <span title={title} className={cx("inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset", TONES[tone])}>{children}</span>;
}

/** The prospect score as a scoreboard digit: hot leads light up in floodlight amber. */
export function Score({ value, size = "md" }: { value: number | null; size?: "md" | "lg" }) {
  const v = value ?? 0;
  const tone = v >= 7 ? "bg-ash-900 text-floodlight" : v >= 5 ? "bg-ash-900 text-white" : "bg-ash-100 text-ash-500";
  return (
    <span title={`Prospect score ${value ?? "not set"} out of 10`} aria-label={`Score ${value ?? "not set"} of 10`}
      className={cx("inline-flex shrink-0 items-center justify-center rounded-md font-score font-semibold tabular-nums leading-none", tone, size === "lg" ? "h-14 w-12 text-4xl" : "h-8 w-7 text-xl")}>{value ?? "–"}</span>
  );
}

export function Card({ title, children, action, className, pad = true }: { title?: ReactNode; children: ReactNode; action?: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx("rounded-xl border border-ash-200 bg-white", className)}>
      {(title || action) && <div className="flex min-h-12 items-center justify-between gap-4 border-b border-ash-100 px-5 py-2.5">{title && <h2 className="text-sm font-semibold text-ash-900">{title}</h2>}{action}</div>}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function PageHead({ title, sub, children, back }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && <Link href={back.href} className="mb-2 inline-block text-sm text-ash-500 hover:text-ash-800">{back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0"><h1 className="text-[26px] font-semibold leading-tight tracking-tight text-ash-900">{title}</h1>{sub && <div className="mt-1.5 max-w-3xl text-sm text-ash-500">{sub}</div>}</div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </div>
  );
}

/** A row of numbers read like a scoreboard: one strip, cells split by hairlines. */
export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mb-6 grid grid-cols-2 divide-ash-200 overflow-hidden rounded-xl border border-ash-200 bg-white md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:divide-x [&>*]:border-ash-200 max-md:[&>*:nth-child(odd)]:border-r max-md:[&>*:nth-child(n+3)]:border-t", className)}>{children}</div>;
}
export function Stat({ label, value, hint, href }: { label: string; value: ReactNode; hint?: string; href?: string }) {
  const body = (
    <div className={cx("h-full px-5 py-4", href && "transition-colors hover:bg-ash-50")}>
      <div className="text-[13px] text-ash-500">{label}</div>
      <div className="mt-1 font-score text-[34px] font-semibold leading-none tabular-nums text-ash-900">{value}</div>
      {hint && <div className="mt-1.5 text-xs text-ash-500">{hint}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg bg-ash-50 px-4 py-7 text-center text-sm text-ash-500">{children}</div>;
}

export function Tabs({ items, active }: { items: { href: string; label: ReactNode; key: string }[]; active: string }) {
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-ash-200 text-sm">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined} className={cx("-mb-px border-b-2 px-3 py-2.5 transition-colors", t.key === active ? "border-ash-900 font-medium text-ash-900" : "border-transparent text-ash-500 hover:text-ash-900")}>{t.label}</Link>
      ))}
    </div>
  );
}

export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-ash-600">
      <span>Page {page} of {pages}</span>
      <div className="flex gap-2">
        {page > 1 && <Link className="rounded-md border border-ash-300 bg-white px-3 py-1.5 hover:bg-ash-50" href={href(page - 1)}>Previous</Link>}
        {page < pages && <Link className="rounded-md border border-ash-300 bg-white px-3 py-1.5 hover:bg-ash-50" href={href(page + 1)}>Next</Link>}
      </div>
    </div>
  );
}

export const inputCls = "w-full rounded-lg border border-ash-300 bg-white px-3 py-2 text-sm transition-colors placeholder:text-ash-400 hover:border-ash-400 focus:border-turf-600 focus:outline-none focus:ring-3 focus:ring-turf-100";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block text-sm", className)}>
      <span className="mb-1.5 block font-medium text-ash-800">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ash-500">{hint}</span>}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={4} {...props} className={cx(inputCls, props.className)} />;
}
export function Select({ options, placeholder, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: (string | { value: string; label: string })[]; placeholder?: string }) {
  return (
    <select {...props} className={cx(inputCls, props.className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function LinkButton({ href, children, variant = "secondary" }: { href: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  return <Link href={href} className={cx("inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
    variant === "primary" ? "bg-turf-600 text-white hover:bg-turf-700" : "border border-ash-300 bg-white text-ash-800 hover:border-ash-400 hover:bg-ash-50")}>{children}</Link>;
}

export function Hidden({ values }: { values: Record<string, string | undefined | null> }) {
  return <>{Object.entries(values).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}</>;
}

export const fmtDate = (d: string | null | undefined) => (d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–");
export const fmtMoney = (n: number | null | undefined) => (n == null ? "–" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n));
export const ago = (d: string | null | undefined) => {
  if (!d) return "never";
  const m = Math.round((Date.now() - Date.parse(d)) / 60000);
  if (m < 60) return `${Math.max(1, m)} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};

const SHORT: Record<string, string> = { us_expansion: "US expansion", ipo: "Going public", funding: "Raised money", global_growth: "Global growth", marketing_push: "Marketing push" };
export const signalShort = (k: string) => SHORT[k] ?? k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function statusOf(t: Pick<Task, "Outreach_Status__c" | "Reply_Outcome__c" | "Subject" | "Status">): { label: string; tone: Tone } {
  if (t.Outreach_Status__c === "Replied") return { label: `Replied: ${t.Reply_Outcome__c ?? "?"}`, tone: t.Reply_Outcome__c === "Interested" ? "green" : "blue" };
  if (t.Outreach_Status__c === "Sent") return { label: "Sent, waiting", tone: "grey" };
  if (t.Outreach_Status__c === "Drafted") return { label: "Draft in mailbox", tone: "amber" };
  if (t.Subject.startsWith("Reply from")) return t.Status === "Completed" ? { label: "Follow-up done", tone: "grey" } : { label: "Follow up", tone: "green" };
  if (t.Subject.startsWith("AI draft")) return t.Status === "Completed" ? { label: "Fixed", tone: "grey" } : { label: "Needs fix", tone: "red" };
  if (t.Subject.startsWith("Note: ")) return { label: "Note", tone: "violet" };
  if (t.Subject.startsWith("Duplicate approach stopped")) return { label: "Duplicate stopped", tone: "red" };
  return t.Status === "Completed" ? { label: "Done", tone: "grey" } : { label: "To do", tone: "indigo" };
}

export const gmailLink = (threadId: string | null) => (threadId ? `https://mail.google.com/mail/u/0/#all/${threadId}` : null);
