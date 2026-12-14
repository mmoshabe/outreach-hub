"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Search, X } from "lucide-react";

export type Column = {
  label: ReactNode;
  /** Right-align numbers. */
  align?: "left" | "right";
  /** Click the header to sort (default true). */
  sort?: boolean;
  /** Offer a "pick a value" filter for this column (for categories like role, stage, client). */
  filter?: boolean;
  /** Name for the filter menu when the label isn't plain text. */
  name?: string;
  className?: string;
};
export type Row = {
  id: string;
  /** What each cell shows (server-rendered). */
  cells: ReactNode[];
  /** What each cell sorts and filters by. */
  values: (string | number | null | undefined)[];
  /** Open this page when the row is clicked (links and buttons inside the row still work). */
  href?: string;
  muted?: boolean;
};

const cmp = (a: Row["values"][number], b: Row["values"][number]) => {
  if (a == null || a === "") return 1;
  if (b == null || b === "") return -1;
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
};

/** A table people can sort (click a header), search and filter, Steep-style. */
export function DataTable({ columns, rows, search = true, placeholder = "Filter rows…", empty = "Nothing to show.", initialSort, toolbar, label }: {
  columns: Column[]; rows: Row[]; search?: boolean; placeholder?: string; empty?: ReactNode; toolbar?: ReactNode; label?: string;
  initialSort?: { col: number; dir: "asc" | "desc" };
}) {
  const router = useRouter();
  const [sort, setSort] = useState(initialSort ?? null);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<number, string>>({});

  const options = useMemo(() => Object.fromEntries(columns.map((c, i) => [i, c.filter
    ? [...new Set(rows.map((r) => r.values[i]).filter((v) => v != null && v !== "").map(String))].sort((a, b) => a.localeCompare(b)) : []])), [columns, rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => Object.entries(filters).every(([i, v]) => !v || String(r.values[+i] ?? "") === v)
      && (!needle || r.values.some((v) => v != null && String(v).toLowerCase().includes(needle))));
    if (sort) out = [...out].sort((a, b) => {
      const x = a.values[sort.col], y = b.values[sort.col], xe = x == null || x === "", ye = y == null || y === "";
      if (xe || ye) return xe && ye ? 0 : xe ? 1 : -1; // empty values always last
      return (sort.dir === "asc" ? 1 : -1) * cmp(x, y);
    });
    return out;
  }, [rows, q, filters, sort]);

  const click = (i: number) => setSort((s) => (s?.col === i ? { col: i, dir: s.dir === "asc" ? "desc" : "asc" }
    : { col: i, dir: rows.some((r) => typeof r.values[i] === "number") ? "desc" : "asc" }));
  const active = Object.values(filters).filter(Boolean).length + (q ? 1 : 0);
  const filterCols = columns.map((c, i) => ({ c, i })).filter(({ c, i }) => c.filter && options[i].length > 1);

  return (
    <div>
      {(search || filterCols.length > 0 || toolbar) && (
        <div className="mb-3 flex flex-wrap items-center gap-1 rounded-xl bg-ash-100 p-1.5">
          {filterCols.map(({ c, i }) => (
            <label key={i} className="relative">
              <span className="sr-only">{c.name ?? String(c.label)}</span>
              <select value={filters[i] ?? ""} onChange={(e) => setFilters((f) => ({ ...f, [i]: e.target.value }))}
                className={`h-8 cursor-pointer appearance-none rounded-lg py-0 pl-2.5 pr-7 text-sm transition-colors hover:bg-white ${filters[i] ? "bg-white text-ink-700 shadow-control" : "bg-transparent text-ash-700"}`}>
                <option value="">{c.name ?? String(c.label)}: all</option>
                {options[i].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
              <ChevronsUpDown aria-hidden className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-ash-400" />
            </label>
          ))}
          {toolbar}
          {active > 0 && (
            <button type="button" onClick={() => { setQ(""); setFilters({}); }} className="flex h-8 items-center gap-1 rounded-lg px-2 text-sm text-ash-600 hover:bg-white">
              <X className="size-3.5" />Clear
            </button>
          )}
          <span className="ml-auto px-2 text-xs tabular-nums text-ash-500">{shown.length === rows.length ? `${rows.length} row${rows.length === 1 ? "" : "s"}` : `${shown.length} of ${rows.length}`}</span>
          {search && (
            <label className="relative">
              <span className="sr-only">{placeholder}</span>
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ash-400" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
                className="h-8 w-52 rounded-lg border border-transparent bg-white pl-8 pr-2.5 text-sm shadow-control outline-none placeholder:text-ash-400 focus:border-ink-500 focus:shadow-focus" />
            </label>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm" aria-label={label}>
          <thead className="border-b border-line text-left text-ash-500">
            <tr>
              {columns.map((c, i) => {
                const on = sort?.col === i, sortable = c.sort !== false;
                const Icon = on ? (sort!.dir === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
                return (
                  <th key={i} scope="col" aria-sort={on ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={`py-2 pr-4 font-[450] last:pr-0 ${c.align === "right" ? "text-right" : ""} ${c.className ?? ""}`}>
                    {sortable ? (
                      <button type="button" onClick={() => click(i)} className={`group inline-flex items-center gap-1 rounded hover:text-ash-900 ${c.align === "right" ? "flex-row-reverse" : ""} ${on ? "text-ash-900" : ""}`}>
                        {c.label}<Icon aria-hidden className={`size-3.5 transition-opacity ${on ? "opacity-100" : "opacity-0 group-hover:opacity-60"}`} />
                      </button>
                    ) : c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <AnimatePresence initial={false}>
              {shown.map((r) => (
                <motion.tr key={r.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
                  onClick={r.href ? (e) => { if (!(e.target as HTMLElement).closest("a,button,input,select,textarea,label,form")) { window.dispatchEvent(new Event("app:navigate")); router.push(r.href!); } } : undefined}
                  className={`${r.href ? "cursor-pointer" : ""} ${r.muted ? "text-ash-400" : ""} transition-colors hover:bg-ash-50`}>
                  {r.cells.map((cell, i) => <td key={i} className={`py-2.5 pr-4 align-middle last:pr-0 ${columns[i]?.align === "right" ? "text-right tabular-nums" : ""}`}>{cell}</td>)}
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
        {!shown.length && <p className="py-8 text-center text-sm text-ash-500">{rows.length ? "No rows match. Clear the filters to see everything." : empty}</p>}
      </div>
    </div>
  );
}
