"use client";
import { useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cx, inputCls } from "./ui";

export function Submit({ children, variant = "primary", size = "md", pendingText = "Saving…", className }: { children: ReactNode; variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md"; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  const style = {
    primary: "border border-ash-900 bg-ash-900 text-white hover:bg-black disabled:opacity-60",
    secondary: "border border-ash-900 bg-transparent text-ash-900 hover:bg-ash-900/5 disabled:opacity-50",
    danger: "border border-rose-700 bg-rose-700 text-white hover:bg-rose-800 disabled:opacity-60",
    ghost: "text-ash-600 hover:bg-ash-900/5 hover:text-ash-900",
  }[variant];
  return <button type="submit" disabled={pending} className={cx("inline-flex items-center justify-center gap-1.5 rounded-full font-[450] transition-colors", size === "sm" ? "px-3 py-1 text-[13px]" : "px-5 py-2 text-[15px]", style, className)}>{pending ? pendingText : children}</button>;
}

/** A delete (or other irreversible) button that asks for a second click in the page, without a browser dialog. */
export function ConfirmSubmit({ children, confirm, pendingText = "Deleting…" }: { children: ReactNode; confirm: string; pendingText?: string }) {
  const [armed, setArmed] = useState(false);
  if (!armed) return <button type="button" onClick={() => setArmed(true)} className="rounded-full px-4 py-2 text-[15px] text-rose-700 hover:bg-rose-50">{children}</button>;
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-rose-50 py-1 pl-4 pr-1 text-sm text-rose-900">
      {confirm}
      <Submit variant="danger" pendingText={pendingText}>Yes</Submit>
      <button type="button" onClick={() => setArmed(false)} className="rounded-full px-3 py-1 text-ash-600 hover:bg-white">Cancel</button>
    </span>
  );
}

/** Shows read-only content with an Edit button; Edit swaps in the form. Closes again after a save. */
export function Editable({ view, children, label = "Edit", startOpen = false }: { view: ReactNode; children: ReactNode; label?: string; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const params = useSearchParams().toString();
  const [openedAt, setOpenedAt] = useState(params);
  if (open && params !== openedAt && params.includes("ok=1")) { setOpen(false); setOpenedAt(params); }
  if (!open) return (
    <div>
      {view}
      <button type="button" onClick={() => { setOpenedAt(params); setOpen(true); }} className="mt-4 rounded-full border border-ash-900 px-4 py-1.5 text-[15px] text-ash-900 hover:bg-ash-900/5">{label}</button>
    </div>
  );
  return <div>{children}<button type="button" onClick={() => setOpen(false)} className="mt-3 text-sm text-ash-500 hover:text-ash-800">Cancel</button></div>;
}

export function Reveal({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const params = useSearchParams().toString();
  const [openedAt, setOpenedAt] = useState(params);
  if (open && params !== openedAt && params.includes("ok=1")) { setOpen(false); setOpenedAt(params); }
  return open ? <div className={className}>{children}<button type="button" onClick={() => setOpen(false)} className="mt-2 text-sm text-ash-500 hover:text-ash-800">Cancel</button></div>
    : <button type="button" onClick={() => { setOpenedAt(params); setOpen(true); }} className="inline-flex items-center gap-1.5 rounded-full border border-ash-900 px-4 py-1.5 text-[15px] text-ash-900 hover:bg-ash-900/5">{label}</button>;
}

export type SignalRow = { signal: string; text: string; url?: string };
/** Edit a brand's signals: type, what happened, and the source link. */
export function SignalEditor({ initial, types }: { initial: SignalRow[]; types: { key: string; label: string; weight: number }[] }) {
  const [rows, setRows] = useState<SignalRow[]>(initial.length ? initial : [{ signal: types[0]?.key ?? "", text: "", url: "" }]);
  const set = (i: number, k: keyof SignalRow, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2 rounded-2xl bg-white p-4 md:grid-cols-[180px_1fr_auto]">
          <select name="sig_type" value={r.signal} onChange={(e) => set(i, "signal", e.target.value)} className={inputCls}>
            {types.map((t) => <option key={t.key} value={t.key}>{t.label} (+{t.weight})</option>)}
            {!types.some((t) => t.key === r.signal) && <option value={r.signal}>{r.signal}</option>}
          </select>
          <div className="space-y-2">
            <input name="sig_text" value={r.text} onChange={(e) => set(i, "text", e.target.value)} placeholder="What happened, e.g. Raised a $40M Series B in March 2026" className={inputCls} />
            <input name="sig_url" value={r.url ?? ""} onChange={(e) => set(i, "url", e.target.value)} placeholder="Source link (https://…)" type="url" className={inputCls} />
          </div>
          <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="self-start rounded-full px-3 py-2 text-sm text-ash-500 hover:bg-rose-50 hover:text-rose-700" aria-label="Remove signal">Remove</button>
        </div>
      ))}
      <button type="button" onClick={() => setRows([...rows, { signal: types[0]?.key ?? "", text: "", url: "" }])} className="text-sm font-medium text-ink-600 hover:text-ink-800">+ Add a signal</button>
    </div>
  );
}

export type SignalDefRow = { key: string; label: string; weight: number };
export function SignalDefEditor({ initial }: { initial: SignalDefRow[] }) {
  const [rows, setRows] = useState(initial);
  const set = (i: number, k: keyof SignalDefRow, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: k === "weight" ? Number(v) : v } : r)));
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[1fr_2fr_90px_70px] gap-2 text-xs font-medium text-ash-500 md:grid"><span>Short name</span><span>What it means (Claude searches for this)</span><span>Weight</span><span /></div>
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2 md:grid-cols-[1fr_2fr_90px_70px]">
          <input name="sig_key" value={r.key} onChange={(e) => set(i, "key", e.target.value)} placeholder="e.g. new_ceo…" className={inputCls} />
          <input name="sig_label" value={r.label} onChange={(e) => set(i, "label", e.target.value)} placeholder="e.g. Appointed a new CEO or CMO…" className={inputCls} />
          <input name="sig_weight" type="number" min={0} max={10} value={r.weight} onChange={(e) => set(i, "weight", e.target.value)} className={inputCls} />
          <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="rounded-full px-3 text-sm text-ash-500 hover:bg-rose-50 hover:text-rose-700">Remove</button>
        </div>
      ))}
      <button type="button" onClick={() => setRows([...rows, { key: "", label: "", weight: 2 }])} className="text-sm font-medium text-ink-600 hover:text-ink-800">+ Add a signal</button>
    </div>
  );
}

export function NavLink({ href, children, exact = false }: { href: string; children: ReactNode; exact?: boolean }) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(`${href}/`);
  return <Link href={href} aria-current={active ? "page" : undefined} className={cx("flex items-center gap-3 rounded-full px-3.5 py-2 text-[15px] transition-colors [&>svg]:shrink-0", active ? "bg-ash-100 text-ash-900 [&>svg]:text-ash-900" : "text-ash-600 hover:text-ash-900 [&>svg]:text-ash-400")}>{children}</Link>;
}
