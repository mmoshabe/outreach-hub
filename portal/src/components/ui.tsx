import Link from "next/link";
import type { ReactNode } from "react";
import type { Task } from "@/lib/data";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Notice({ text, ok }: { text?: string; ok?: string }) {
  if (!text) return null;
  const good = ok === "1";
  return (
    <div role="status" aria-live="polite" className={cx("mb-6 flex items-start gap-2.5 rounded-2xl px-4 py-3 text-[15px]",
      good ? "bg-ash-100 text-ash-900" : "bg-peach text-sienna")}>
      <span aria-hidden className="font-medium">{good ? "✓" : "!"}</span><span>{text}</span>
    </div>
  );
}

const TONES = {
  green: "bg-peach text-sienna", amber: "bg-peach-soft text-sienna",
  blue: "text-ash-800 ring-1 ring-inset ring-ash-300", grey: "text-ash-500 ring-1 ring-inset ring-ash-300",
  red: "bg-rose-50 text-rose-800", violet: "bg-white text-ash-700 ring-1 ring-inset ring-ash-200",
  indigo: "bg-white text-ash-900 ring-1 ring-inset ring-ash-300",
};
export type Tone = keyof typeof TONES;
export function Badge({ children, tone = "grey", title }: { children: ReactNode; tone?: Tone; title?: string }) {
  return <span title={title} className={cx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-[450]", TONES[tone])}>{children}</span>;
}

/** The prospect score: hot leads (7+) get the one warm accent; the rest stay ink on mist. */
export function Score({ value, size = "md" }: { value: number | null; size?: "md" | "lg" }) {
  const v = value ?? 0;
  const tone = v >= 7 ? "bg-peach text-sienna" : v >= 5 ? "bg-ash-900 text-white" : "bg-ash-100 text-ash-500";
  return (
    <span title={`Prospect score ${value ?? "not set"} out of 10`} aria-label={`Score ${value ?? "not set"} of 10`}
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-serif tabular-nums leading-none", tone, size === "lg" ? "h-14 w-14 text-[28px]" : "h-8 w-8 text-base")}>{value ?? "–"}</span>
  );
}

export function Card({ title, children, action, className, pad = true, accent = false }: { title?: ReactNode; children: ReactNode; action?: ReactNode; className?: string; pad?: boolean; accent?: boolean }) {
  return (
    <section className={cx("rounded-3xl", accent ? "bg-peach text-sienna [&_.text-ash-500]:text-sienna/75 [&_.text-ash-600]:text-sienna/85" : "bg-ash-100", className)}>
      {(title || action) && <div className="flex min-h-14 items-center justify-between gap-4 px-6 pt-4">{title && <h2 className={cx("text-[17px] font-medium tracking-[-0.01em]", accent ? "text-sienna" : "text-ash-900")}>{title}</h2>}{action}</div>}
      <div className={pad ? "px-6 pb-6 pt-3" : "pb-2"}>{children}</div>
    </section>
  );
}

export function PageHead({ title, sub, children, back }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-8">
      {back && <Link href={back.href} className="mb-3 inline-block text-[15px] text-ash-500 hover:text-ash-900">{back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0"><h1 className="font-serif text-[44px] font-normal leading-[1.15] tracking-[-0.015em] text-ash-900">{title}</h1>{sub && <div className="mt-2 max-w-2xl text-[17px] leading-[1.4] text-ash-500">{sub}</div>}</div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </div>
  );
}

/** The page's numbers on one floating white sheet: the only elevated surface on a page. */
export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mb-8 grid grid-cols-2 overflow-hidden rounded-[20px] bg-white shadow-float md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:divide-x md:divide-ash-200", className)}>{children}</div>;
}

export function Stat({ label, value, hint, href }: { label: string; value: ReactNode; hint?: string; href?: string }) {
  const body = (
    <div className={cx("h-full px-6 py-5", href && "transition-colors hover:bg-ash-50")}>
      <div className="text-[15px] text-ash-500">{label}</div>
      <div className="mt-1.5 font-serif text-[40px] leading-none tracking-[-0.02em] tabular-nums text-ash-900">{value}</div>
      {hint && <div className="mt-2 text-sm text-ash-500">{hint}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl bg-white/70 px-5 py-8 text-center text-[15px] text-ash-500">{children}</div>;
}

export function Tabs({ items, active }: { items: { href: string; label: ReactNode; key: string }[]; active: string }) {
  return (
    <div className="mb-6 flex flex-wrap gap-1.5 text-[15px]">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined} className={cx("rounded-full px-4 py-1.5 transition-colors", t.key === active ? "bg-ash-900 text-white" : "text-ash-600 hover:bg-ash-100 hover:text-ash-900")}>{t.label}</Link>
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
        {page > 1 && <Link className="rounded-full border border-ash-900 px-4 py-1.5 hover:bg-ash-100" href={href(page - 1)}>Previous</Link>}
        {page < pages && <Link className="rounded-full border border-ash-900 px-4 py-1.5 hover:bg-ash-100" href={href(page + 1)}>Next</Link>}
      </div>
    </div>
  );
}

export const inputCls = "w-full rounded-2xl border border-ash-200 bg-white px-4 py-2.5 text-[15px] transition-colors placeholder:text-ash-400 hover:border-ash-300 focus:border-ash-900 focus:outline-none focus:ring-0";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block text-sm", className)}>
      <span className="mb-1.5 block font-[480] text-ash-900">{label}</span>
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
  return <Link href={href} className={cx("inline-flex items-center gap-1.5 rounded-full border px-5 py-2 text-[15px] transition-colors",
    variant === "primary" ? "border-ash-900 bg-ash-900 text-white hover:bg-black" : "border-ash-900 bg-transparent text-ash-900 hover:bg-ash-100")}>{children}</Link>;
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
