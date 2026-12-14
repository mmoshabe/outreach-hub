import Link from "next/link";
import type { ReactNode } from "react";
import type { Task } from "@/lib/data";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Notice({ text, ok }: { text?: string; ok?: string }) {
  if (!text) return null;
  const good = ok === "1";
  return (
    <div role="status" aria-live="polite" className={cx("mb-5 flex items-center gap-2 rounded-lg px-3 py-2 text-sm", good ? "bg-[#e6f4eb] text-[#386338]" : "bg-[#fdf1f2] text-[#bd1823]")}>
      <span aria-hidden className="font-[520]">{good ? "✓" : "!"}</span><span>{text}</span>
    </div>
  );
}

const TONES = {
  green: "bg-[#e6f4eb] text-[#386338]", amber: "bg-[#f8f5e2] text-[#8a600a]",
  blue: "bg-tint text-ink-700", grey: "bg-fill text-ash-600",
  red: "bg-[#fdf1f2] text-[#bd1823]", violet: "bg-[#f2edfc] text-[#6c49bb]",
  indigo: "bg-tint text-ink-700",
};
export type Tone = keyof typeof TONES;
export function Badge({ children, tone = "grey", title }: { children: ReactNode; tone?: Tone; title?: string }) {
  return <span title={title} className={cx("inline-flex h-5 items-center whitespace-nowrap rounded-[5px] px-1.5 text-xs font-[450]", TONES[tone])}>{children}</span>;
}

/** The prospect score as a value chip: 7+ in the interactive blue, the rest neutral. */
export function Score({ value, size = "md" }: { value: number | null; size?: "md" | "lg" }) {
  const v = value ?? 0;
  const tone = v >= 7 ? "bg-tint text-ink-700" : v >= 5 ? "bg-fill text-ash-900" : "bg-fill text-ash-400";
  return (
    <span title={`Prospect score ${value ?? "not set"} out of 10`} aria-label={`Score ${value ?? "not set"} of 10`}
      className={cx("inline-flex shrink-0 items-center justify-center rounded-md font-[520] tabular-nums", tone, size === "lg" ? "h-9 min-w-9 px-2 text-lg" : "h-6 min-w-6 px-1 text-sm")}>{value ?? "–"}</span>
  );
}

export function Card({ title, children, action, className, pad = true, accent = false }: { title?: ReactNode; children: ReactNode; action?: ReactNode; className?: string; pad?: boolean; accent?: boolean }) {
  return (
    <section className={cx("rounded-xl border border-line", accent ? "bg-ink-50" : "bg-white", className)}>
      {(title || action) && <div className="flex min-h-12 items-center justify-between gap-4 px-4 pt-3">{title && <h2 className="text-base font-[520] text-ash-900">{title}</h2>}{action}</div>}
      <div className={pad ? "px-4 pb-4 pt-2" : "pb-1"}>{children}</div>
    </section>
  );
}

/** The panel's 51px top bar: breadcrumb on the left, actions on the right (Steep's header). */
export function TopBar({ title, back, children }: { title: ReactNode; back?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <div className="sticky top-0 z-20 -mx-6 mb-6 flex h-[51px] items-center justify-between gap-4 bg-white/90 px-6 backdrop-blur">
      <div className="flex min-w-0 items-center gap-2 text-sm">
        {back && <><Link href={back.href} className="text-ash-500 transition-colors hover:text-ash-900">{back.label.replace(/^←\s*/, "")}</Link><span aria-hidden className="text-ash-300">/</span></>}
        <span className="truncate font-[450] text-ash-900">{title}</span>
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function PageHead({ title, sub, children, back, crumb }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; back?: { href: string; label: string }; crumb?: string }) {
  return (
    <>
      <TopBar title={crumb ?? title} back={back}>{children}</TopBar>
      <div className="mb-6 min-w-0">
        <h1 className="text-[22px] font-[520] leading-7 tracking-[-0.01em] text-ash-900">{title}</h1>
        {sub && <div className="mt-1 max-w-3xl text-base text-ash-500">{sub}</div>}
      </div>
    </>
  );
}

/** KPI tiles in one hairline card, divided like Steep's report tiles. */
export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-white md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:divide-x md:divide-line", className)}>{children}</div>;
}

export function Stat({ label, value, hint, href }: { label: string; value: ReactNode; hint?: string; href?: string }) {
  const body = (
    <div className={cx("h-full px-4 py-3.5", href && "transition-colors hover:bg-ash-50")}>
      <div className="text-sm text-ash-500">{label}</div>
      <div className="mt-1 text-2xl font-[420] leading-7 tabular-nums text-ash-900">{value}</div>
      {hint && <div className="mt-0.5 text-sm text-ash-500">{hint}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg px-4 py-8 text-center text-sm text-ash-500">{children}</div>;
}

/** Segmented control, like Steep's time grains and report filters. */
export function Tabs({ items, active }: { items: { href: string; label: ReactNode; key: string }[]; active: string }) {
  return (
    <div className="mb-5 inline-flex max-w-full flex-wrap gap-0.5 rounded-lg bg-ash-100 p-0.5 text-sm">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined} className={cx("flex h-7 items-center rounded-md px-2.5 transition-colors", t.key === active ? "bg-white font-[450] text-ash-900 shadow-elevated" : "text-ash-500 hover:text-ash-900")}>{t.label}</Link>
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
        {page > 1 && <Link className={btnCls("secondary")} href={href(page - 1)}>Previous</Link>}
        {page < pages && <Link className={btnCls("secondary")} href={href(page + 1)}>Next</Link>}
      </div>
    </div>
  );
}

export const inputCls = "w-full rounded-lg border border-line bg-white px-2.5 py-[7px] text-sm text-ash-900 shadow-control transition-shadow placeholder:text-ash-400 hover:border-[#00000026] focus:border-ink-500 focus:shadow-focus focus:outline-none";

/** Filters inside Steep's grey filter band: borderless selects that fill on hover, and a white search box on the right. */
export const bandCls = "mb-4 flex flex-wrap items-center gap-1 rounded-xl bg-ash-100 p-1.5";
export const bandSelectCls = "h-8 w-auto! cursor-pointer rounded-lg! border-0! bg-transparent! py-0! pl-2.5! pr-7! font-[450] shadow-none! hover:bg-fill! focus:shadow-focus!";
export const bandSearchCls = "h-8 py-0! md:ml-auto md:w-60!";

/** Steep's pill buttons: 32px, 13px/450. */
export const btnCls = (variant: "primary" | "secondary" | "ghost" | "danger" = "secondary", size: "sm" | "md" = "md") => cx(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-[450] transition-colors disabled:pointer-events-none disabled:opacity-50 [&>svg]:size-4",
  size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-sm",
  { primary: "bg-ash-900 text-white hover:bg-black", secondary: "border border-line bg-white text-ash-900 shadow-control hover:bg-ash-50", ghost: "text-ash-900 hover:bg-fill", danger: "bg-[#d9303b] text-white hover:bg-[#bd1823]" }[variant]);

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block text-sm", className)}>
      <span className="mb-1.5 block font-[450] text-ash-900">{label}</span>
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
  return <Link href={href} className={btnCls(variant)}>{children}</Link>;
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

/** A team member's name that opens their page. */
export function PersonLink({ name, children, className = "" }: { name: string | null | undefined; children?: ReactNode; className?: string }) {
  if (!name) return <>{children ?? "–"}</>;
  return <Link href={`/people/${encodeURIComponent(name)}`} className={`text-ink-600 hover:underline ${className}`}>{children ?? name}</Link>;
}

const fmtWhen = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** "Added 3 Dec 2026 by Sam · Last changed 12 Dec 2026, 14:05 by Priya". */
export function RecordInfo({ r, className = "" }: { r: { CreatedDate?: string; LastModifiedDate?: string; Added_By__c?: string | null; Changed_By__c?: string | null }; className?: string }) {
  if (!r.CreatedDate && !r.LastModifiedDate) return null;
  const by = (n?: string | null) => (n ? <> by <PersonOrBot name={n} /></> : null);
  const changed = r.LastModifiedDate && r.CreatedDate && Math.abs(Date.parse(r.LastModifiedDate) - Date.parse(r.CreatedDate)) > 60_000;
  return (
    <div className={`text-xs text-ash-500 ${className}`}>
      {r.CreatedDate && <span title={fmtWhen(r.CreatedDate)}>Added {fmtDate(r.CreatedDate)}{by(r.Added_By__c)}</span>}
      {changed && <><span className="mx-1.5 text-ash-300">·</span><span>Last changed {fmtWhen(r.LastModifiedDate!)}{by(r.Changed_By__c)}</span></>}
    </div>
  );
}
/** A person's name links to their page; an automation's name ("Draft writer") and "X via Claude" are shown as they are. */
const AUTOMATIONS = ["Brand discovery", "Inbox sheet import", "Research automation", "Draft writer", "Reply tracker", "Auto-start"];
export function PersonOrBot({ name }: { name: string }) {
  const bot = AUTOMATIONS.includes(name) || name.endsWith("(inbox sheet)");
  if (bot) return <span className="text-ash-700" title="An automation">{name}</span>;
  const m = name.match(/^(.*) via Claude$/);
  return m ? <><PersonLink name={m[1]} /> <span className="text-ash-400">via Claude</span></> : <PersonLink name={name} />;
}
