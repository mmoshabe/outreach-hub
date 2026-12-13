"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, CornerDownLeft, LogOut, Search, Settings } from "lucide-react";
import { cx } from "./ui";

/** Closes a popover on Escape or a click outside it. */
function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open, close, ref]);
}

export const popoverCls = "rounded-[14px] bg-white/90 p-1.5 text-sm shadow-pop backdrop-blur-xl";
export const menuItemCls = "flex h-8 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-ash-900 transition-colors hover:bg-fill [&>svg]:size-4 [&>svg]:text-ash-500";

/** The workspace switcher at the top of the sidebar: who is signed in, settings and switching user. */
export function WorkspaceMenu({ name, role, logout, settingsHref }: { name: string; role: string; logout: () => Promise<void>; settingsHref: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), ref);
  return (
    <div ref={ref} className="relative min-w-0">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" className="flex h-8 max-w-full items-center gap-2 rounded-md px-1.5 text-sm font-[520] text-ash-900 transition-colors hover:bg-fill">
        <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-tint text-[11px] font-[520] text-ink-700">O</span>
        <span className="truncate">Outreach hub</span>
        <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 text-ash-500" />
      </button>
      {open && (
        <div role="menu" className={cx(popoverCls, "absolute left-0 top-10 z-50 w-64")}>
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-ash-900 text-xs font-[520] text-white">{name.slice(0, 1)}</span>
            <div className="min-w-0 leading-tight"><div className="truncate font-[450] text-ash-900">{name}</div><div className="text-xs text-ash-500">{role}</div></div>
          </div>
          <div className="my-1 h-px bg-line" />
          <div className={menuItemCls}><span aria-hidden className="flex size-4 items-center justify-center rounded-[4px] bg-tint text-[10px] font-[520] text-ink-700">O</span>Outreach hub<Check aria-hidden className="ml-auto" /></div>
          <div className="my-1 h-px bg-line" />
          <Link role="menuitem" href={settingsHref} onClick={() => setOpen(false)} className={menuItemCls}><Settings aria-hidden />Settings</Link>
          <form action={logout}><button role="menuitem" className={menuItemCls}><LogOut aria-hidden />Switch user</button></form>
        </div>
      )}
    </div>
  );
}

export type JumpItem = { href: string; label: string; icon: ReactNode };

/** Steep's "Jump to" palette: ⌘K or the search icon; type to filter pages or search everything. */
export function JumpTo({ items }: { items: JumpItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setQ(""); setSel(0); };
  useDismiss(open, close, box);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    const pages = items.filter((i) => !t || i.label.toLowerCase().includes(t));
    return t ? [{ href: `/search?q=${encodeURIComponent(q.trim())}`, label: `Search for “${q.trim()}”`, icon: <Search aria-hidden /> }, ...pages] : pages;
  }, [q, items]);
  const go = (i: number) => { const r = results[i]; if (r) { close(); router.push(r.href); } };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Search (⌘K)" title="Search (⌘K)" className="flex size-8 items-center justify-center rounded-md text-ash-600 transition-colors hover:bg-fill hover:text-ash-900"><Search aria-hidden className="size-4" /></button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/10 pt-[12vh]">
          <div ref={box} role="dialog" aria-label="Jump to" className="mx-auto w-[min(560px,92vw)] overflow-hidden rounded-[14px] bg-white/95 shadow-pop backdrop-blur-xl">
            <div className="flex items-center gap-2.5 px-4">
              <Search aria-hidden className="size-4 text-ash-500" />
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} placeholder="Jump to…" aria-label="Jump to"
                onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); } if (e.key === "Enter") { e.preventDefault(); go(sel); } }}
                className="h-12 flex-1 bg-transparent text-lg text-ash-900 placeholder:text-ash-400 focus:shadow-none focus:outline-none" />
            </div>
            <div className="max-h-80 overflow-auto border-t border-line p-1.5">
              {results.map((r, i) => (
                <button key={r.href} type="button" onMouseEnter={() => setSel(i)} onClick={() => go(i)} className={cx("flex h-8 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm text-ash-900 [&>svg]:size-4 [&>svg]:text-ash-500", i === sel && "bg-fill")}>
                  {r.icon}{r.label}{i === sel && <CornerDownLeft aria-hidden className="ml-auto" />}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2 text-xs text-ash-500">
              <span>Search brands, people, deals and pages</span>
              <kbd className="rounded-[5px] bg-fill px-1.5 py-0.5 font-sans text-[11px] text-ash-600">Esc</kbd>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
