"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";

// A small SVG chart in the style of Steep's metric charts: smooth lines with hollow points, a faint area
// under the first series, dashed gridlines, value chips, and a hover crosshair with a tooltip. No dependencies.

import { PALETTE } from "@/lib/palette";
export type ChartSeries = { name: string; values: (number | null)[]; color?: string; dashed?: boolean };
type Unit = "count" | "money" | "percent";

const fmt = (v: number, unit: Unit, short = true) => {
  if (unit === "percent") return `${Math.round(v * 100)}%`;
  const n = new Intl.NumberFormat("en-US", { notation: short && Math.abs(v) >= 1000 ? "compact" : "standard", maximumFractionDigits: short ? 1 : 0 }).format(v);
  return unit === "money" ? `$${n}` : n;
};

function niceMax(max: number, unit: Unit) {
  if (unit === "percent") return max <= 0 ? 1 : Math.min(1, Math.ceil(max * 10) / 10) || 1;
  if (max <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => max / s <= 4) ?? pow * 10;
  return Math.max(4, Math.ceil(max / step) * step);
}

/** Monotone cubic interpolation, so curves never overshoot the data (as in Steep's charts). */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  const n = pts.length, dx: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + h * t[i]} ${pts[i + 1][0] - h},${pts[i + 1][1] - h * t[i + 1]} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

export function Chart({ labels, series, unit = "count", type = "line", height = 260, valueLabels = false, highlight, axis = true, legend = false }:
  { labels: string[]; series: ChartSeries[]; unit?: Unit; type?: "line" | "bar"; height?: number; valueLabels?: boolean; highlight?: number; axis?: boolean;
    /** Show a legend whose items switch each series on and off. */ legend?: boolean }) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const all = series.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] }));
  const S = all.filter((s) => !hidden.has(s.name));
  const toggle = (name: string) => setHidden((h) => { const n = new Set(h); if (n.has(name)) n.delete(name); else if (n.size < all.length - 1) n.add(name); return n; });
  const max = niceMax(Math.max(0, ...S.flatMap((s) => s.values.map((v) => v ?? 0))), unit);
  const L = axis ? 40 : 8, R = axis ? 12 : 8, T = valueLabels ? 26 : 12, B = 26;
  const iw = w - L - R, ih = height - T - B, n = labels.length;
  const x = (i: number) => (type === "bar" ? L + (iw / n) * (i + 0.5) : L + (n <= 1 ? iw / 2 : (iw * i) / (n - 1)));
  const y = (v: number) => T + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
  const showDots = n <= 45;
  const chipEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70))));

  const paths = useMemo(() => S.map((s) => {
    const pts = s.values.map((v, i) => (v == null ? null : ([x(i), y(v)] as [number, number]))).filter(Boolean) as [number, number][];
    return { line: smooth(pts), area: pts.length > 1 ? `${smooth(pts)} L${pts[pts.length - 1][0]},${T + ih} L${pts[0][0]},${T + ih} Z` : "", pts };
  }), [S, w, max, n]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(); const px = e.clientX - r.left;
    if (px < L - 8 || px > w - R + 8 || !n) return setHover(null);
    const i = type === "bar" ? Math.floor(((px - L) / iw) * n) : Math.round(((px - L) / iw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const groupW = (iw / n) * 0.62, barW = Math.max(2, Math.min(28, groupW / S.length - 2));

  return (
    <div ref={box} className="relative w-full select-none">
      {legend && all.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1 text-sm">
          {all.map((s) => {
            const off = hidden.has(s.name);
            return (
              <button key={s.name} type="button" onClick={() => toggle(s.name)} aria-pressed={!off} title={off ? `Show ${s.name}` : `Hide ${s.name}`}
                className={`flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-fill ${off ? "text-ash-400 line-through" : "text-ash-600"}`}>
                <span className="size-2 rounded-full transition-opacity" style={{ background: s.color, opacity: off ? 0.3 : 1 }} />{s.name}
              </button>
            );
          })}
        </div>
      )}
      <svg width={w} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label={`${S.map((s) => s.name).join(", ")} chart`} className="block overflow-visible">
        <defs>{S.map((s, i) => <linearGradient key={i} id={`g${i}-${s.color.slice(1)}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity="0.14" /><stop offset="1" stopColor={s.color} stopOpacity="0" /></linearGradient>)}</defs>
        {ticks.map((t) => (!axis && t > 0) ? null : (
          <g key={t}>
            <line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke="#00000014" strokeDasharray={t === 0 ? undefined : "3 3"} />
            {axis && <text x={L - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ash-500 text-[11px]">{fmt(t, unit)}</text>}
          </g>
        ))}
        {type === "line" && labels.map((_, i) => i % every === 0 && <line key={i} x1={x(i)} x2={x(i)} y1={T} y2={T + ih} stroke="#0000000d" strokeDasharray="3 3" />)}
        {labels.map((l, i) => (i % every === 0 || i === n - 1) && (i === n - 1 && i % every !== 0 && (n - 1) % every < every * 0.6 ? null :
          highlight === i ? <g key={i} transform={`translate(${x(i)},${height - 12})`}><rect x={-l.length * 3.4 - 6} y={-8} width={l.length * 6.8 + 12} height={16} rx={8} fill="#5695f1" /><text textAnchor="middle" dy="0.34em" className="fill-white text-[11px] font-[450]">{l}</text></g>
            : <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="fill-ash-500 text-[11px]">{l}</text>))}

        {type === "bar" ? S.map((s, si) => s.values.map((v, i) => v == null || v === 0 ? null : (
          <motion.rect key={`${s.name}-${i}`} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.4, ease: "easeOut", delay: Math.min(i * 0.015, 0.3) }}
            style={{ transformOrigin: `0px ${T + ih}px`, transformBox: "view-box" }} x={x(i) - (S.length * (barW + 2)) / 2 + si * (barW + 2) + 1} y={y(v)} width={barW} height={Math.max(1, T + ih - y(v))} rx={Math.min(3, barW / 2)} fill={highlight != null && highlight !== i ? "#bdd5fa" : s.color} opacity={hover == null || hover === i ? 1 : 0.6} />
        ))) : paths.map((p, si) => (
          <g key={si}>
            {si === 0 && !S[si].dashed && p.area && <path d={p.area} fill={`url(#g${si}-${S[si].color.slice(1)})`} />}
            <motion.path key={`${S[si].name}-${n}`} d={p.line} fill="none" stroke={S[si].color} strokeWidth={1.6} strokeDasharray={S[si].dashed ? "4 4" : undefined} strokeLinecap="round"
              initial={S[si].dashed ? { opacity: 0 } : { pathLength: 0, opacity: 0.4 }} animate={S[si].dashed ? { opacity: 1 } : { pathLength: 1, opacity: 1 }} transition={{ duration: 0.6, ease: "easeOut" }} />
            {showDots && p.pts.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={i === p.pts.length - 1 ? 3.2 : 2.8} fill={i === p.pts.length - 1 ? S[si].color : "white"} stroke={S[si].color} strokeWidth={1.3} />)}
          </g>
        ))}

        {valueLabels && S.slice(0, 2).map((s, si) => s.values.map((v, i) => {
          if (v == null || v === 0 || (i % chipEvery !== 0 && i !== n - 1) || (si > 0 && S.length > 1)) return null;
          const t = fmt(v, unit); const cw = t.length * 6.4 + 10;
          return <g key={`${si}-${i}`} transform={`translate(${x(i)},${y(v) - 14})`}><rect x={-cw / 2} y={-9} width={cw} height={17} rx={4} fill="#e9f1fe" /><text textAnchor="middle" dy="0.34em" className="fill-ink-700 text-[11px] font-[450]">{t}</text></g>;
        }))}

        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ih} stroke="#00000026" />}
        {hover != null && type === "line" && S.map((s, si) => s.values[hover] == null ? null : <circle key={si} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={s.color} stroke="white" strokeWidth={1.5} />)}
      </svg>
      {hover != null && (
        <div className="pointer-events-none absolute z-10 min-w-36 rounded-[10px] bg-white/95 px-3 py-2 text-xs shadow-pop backdrop-blur" style={{ left: Math.min(Math.max(x(hover) + 12, 0), w - 170), top: 4 }}>
          <div className="mb-1 font-[450] text-ash-900">{labels[hover]}</div>
          {S.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-4 text-ash-600">
              <span className="flex min-w-0 items-center gap-1.5"><span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} /><span className="truncate">{s.name}</span></span>
              <span className="font-[450] tabular-nums text-ash-900">{s.values[hover] == null ? "–" : fmt(s.values[hover]!, unit, false)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Legend({ series }: { series: ChartSeries[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-ash-600">
      {series.map((s, i) => <span key={s.name} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: s.color ?? PALETTE[i % PALETTE.length] }} />{s.name}</span>)}
    </div>
  );
}

/** A tiny trend line for catalog rows. */
export function Spark({ values, color = PALETTE[0] }: { values: (number | null)[]; color?: string }) {
  const w = 96, h = 24, vs = values.map((v) => v ?? 0), max = Math.max(1, ...vs);
  const pts = vs.map((v, i) => [(w * i) / Math.max(1, vs.length - 1), h - 2 - (v / max) * (h - 4)] as [number, number]);
  return <svg width={w} height={h} aria-hidden><path d={smooth(pts)} fill="none" stroke={color} strokeWidth={1.4} /></svg>;
}
