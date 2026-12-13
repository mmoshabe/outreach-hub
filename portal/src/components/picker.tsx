"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, Search } from "lucide-react";
import { cx } from "./ui";

export type PickItem = { href: string; label: string; active?: boolean; icon?: ReactNode; hint?: string };
export type PickGroup = { label?: string; items: PickItem[] };

/** Steep's picker: a popover with a search box, grouped options and a check on the active one. Escape or a click outside closes it. */
export function Picker({ trigger, label, groups, search = true, placeholder = "Search", align = "right", radio = false, footer, className }:
  { trigger: ReactNode; label: string; groups: PickGroup[]; search?: boolean; placeholder?: string; align?: "left" | "right"; radio?: boolean; footer?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", key); document.addEventListener("mousedown", down);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("mousedown", down); };
  }, [open]);
  const t = q.trim().toLowerCase();
  const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => !t || i.label.toLowerCase().includes(t)) })).filter((g) => g.items.length);
  return (
    <div ref={ref} className={cx("relative", className)}>
      <button type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen(!open); setQ(""); }} className="contents">{trigger}</button>
      {open && (
        <div role="listbox" aria-label={label} className={cx("absolute top-[calc(100%+6px)] z-40 w-60 rounded-[14px] bg-white/95 p-1.5 text-sm shadow-pop backdrop-blur-xl", align === "right" ? "right-0" : "left-0")}>
          {search && (
            <div className="mb-1 flex h-8 items-center gap-2 border-b border-line px-2.5 pb-1">
              <Search aria-hidden className="size-3.5 text-ash-500" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-ash-400 focus:shadow-none focus:outline-none" />
            </div>
          )}
          <div className="max-h-72 overflow-auto">
            {shown.map((g, gi) => (
              <div key={gi} className={cx(gi > 0 && "mt-1 border-t border-line pt-1")}>
                {g.label && <div className="px-2.5 pb-1 pt-1.5 text-xs font-[450] text-ash-500">{g.label}</div>}
                {g.items.map((i) => (
                  <Link key={i.href + i.label} href={i.href} scroll={false} role="option" aria-selected={!!i.active} onClick={() => setOpen(false)}
                    className="flex h-8 items-center gap-2.5 rounded-[10px] px-2.5 text-ash-900 transition-colors hover:bg-fill [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ash-500">
                    {i.icon}<span className="min-w-0 flex-1 truncate">{i.label}</span>
                    {i.hint && <span className="text-xs text-ash-400">{i.hint}</span>}
                    {radio ? <span aria-hidden className={cx("flex size-3.5 items-center justify-center rounded-full border", i.active ? "border-ink-500 bg-ink-500" : "border-ash-300")}>{i.active && <span className="size-1.5 rounded-full bg-white" />}</span>
                      : i.active && <Check aria-hidden className="text-ash-900!" />}
                  </Link>
                ))}
              </div>
            ))}
            {!shown.length && <div className="px-2.5 py-3 text-center text-ash-500">Nothing matches</div>}
          </div>
          {footer && <div className="mt-1 border-t border-line pt-1.5">{footer}</div>}
        </div>
      )}
    </div>
  );
}
