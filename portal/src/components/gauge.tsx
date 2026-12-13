import { cx } from "./ui";

/** Steep's target ring: progress towards a target as an arc, with the share in the middle. */
export function Gauge({ value, size = 112, label }: { value: number; size?: number; label?: string }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e9f1fe" strokeWidth={8} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={value >= 1 ? "#5fb98c" : "#5695f1"} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />
      </svg>
      <div className="absolute text-center leading-tight">
        <div className={cx("font-[520] tabular-nums", size >= 100 ? "text-xl" : "text-sm")}>{Math.round(value * 100)}%</div>
        {label && <div className="text-xs text-ash-500">{label}</div>}
      </div>
    </div>
  );
}

/** A thin progress bar towards a target. */
export function Progress({ value }: { value: number }) {
  return <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.round(value * 100))}%`, background: value >= 1 ? "#5fb98c" : "#5695f1" }} /></div>;
}
