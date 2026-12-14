"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, Globe, Search, ShieldCheck, Sparkles, Users, X, AlertTriangle } from "lucide-react";
import { Skeleton, Spinner } from "@/components/motion";

type Finished = { at: string; subject: string; summary: string; recent: boolean };
export type ResearchView = { running: boolean; startedAt: string | null; failed: boolean; finished: Finished | null };

/* The workflow doesn't report its progress step by step, so the stages follow the usual timing of a run. */
const STAGES = [
  { from: 0, icon: Search, label: "Searching the web" },
  { from: 25, icon: Globe, label: "Reading sources" },
  { from: 70, icon: Users, label: "Finding decision-makers" },
  { from: 130, icon: ShieldCheck, label: "Checking every fact has a source" },
  { from: 180, icon: Sparkles, label: "Saving to the brand" },
];

function useElapsed(since: string | null) {
  // Starts in the browser only, so the server's HTML and the first client render agree.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0), t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  return since && now ? Math.max(0, Math.floor((now - Date.parse(since)) / 1000)) : null;
}

/** While research runs: animated stages, elapsed time, and the page refreshes itself until results arrive. */
function Running({ startedAt }: { startedAt: string | null }) {
  const router = useRouter();
  const secs = useElapsed(startedAt), elapsed = secs ?? 0;
  useEffect(() => { const t = setInterval(() => router.refresh(), 5000); return () => clearInterval(t); }, [router]);
  const current = STAGES.reduce((k, s, i) => (elapsed >= s.from ? i : k), 0);
  const mm = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  return (
    <motion.div role="status" aria-live="polite" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
      className="relative mb-6 overflow-hidden rounded-xl border border-ink-200 bg-tint p-4">
      <motion.div aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-ink-500/70"
        initial={{ scaleX: 0, originX: 0 }} animate={{ scaleX: Math.min(0.95, elapsed / 240) }} transition={{ ease: "easeOut", duration: 0.8 }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-[480] text-ink-800"><Spinner size={14} />Researching this brand…</div>
        <span className="text-xs tabular-nums text-ash-500">{secs !== null && `${mm} · `}usually 2–4 minutes · this page updates by itself</span>
      </div>
      <ol className="mt-3 grid gap-1.5 sm:grid-cols-5">
        {STAGES.map((s, i) => {
          const Icon = s.icon, done = i < current, now = i === current;
          return (
            <motion.li key={s.label} initial={{ opacity: 0, y: 4 }} animate={{ opacity: done || now ? 1 : 0.45, y: 0 }} transition={{ delay: i * 0.06 }}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${now ? "bg-white text-ink-800 shadow-sm" : "text-ash-600"}`}>
              <span className="relative grid size-5 shrink-0 place-items-center">
                {done ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="grid size-5 place-items-center rounded-full bg-[#e6f6ec] text-[#1a7f45]"><Check size={12} /></motion.span>
                  : now ? <><motion.span aria-hidden className="absolute inset-0 rounded-full bg-ink-500/20" animate={{ scale: [1, 1.6], opacity: [0.6, 0] }} transition={{ duration: 1.2, repeat: Infinity }} /><Icon size={13} /></>
                  : <Icon size={13} />}
              </span>
              {s.label}
            </motion.li>
          );
        })}
      </ol>
    </motion.div>
  );
}

/** Banner above the brand's tabs: running, just finished, or a run that never came back. */
export function ResearchBanner({ state }: { state: ResearchView }) {
  const [hidden, setHidden] = useState<string | null>(null);
  const fresh = state.finished?.recent && !state.running ? state.finished : null;
  return (
    <AnimatePresence mode="wait" initial={false}>
      {state.running ? <Running key="run" startedAt={state.startedAt} />
        : state.failed ? (
          <motion.div key="fail" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="mb-6 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />The last research run didn&apos;t finish. Nothing was changed; you can start it again.
          </motion.div>)
        : fresh && hidden !== fresh.at ? (
          <motion.div key={fresh.at} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}
            className="mb-6 flex items-start gap-3 rounded-xl border border-[#bfe6cd] bg-[#f1faf4] p-4 text-sm">
            <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 400, damping: 18 }}
              className="grid size-6 shrink-0 place-items-center rounded-full bg-[#1a7f45] text-white"><Check size={14} /></motion.span>
            <div className="min-w-0 flex-1"><div className="font-[480] text-ash-900">Research finished</div>
              <p className="mt-0.5 text-ash-700">{fresh.summary.replace(/\s*AI cost \$[\d.]+\.?/, "")}</p></div>
            <button type="button" onClick={() => setHidden(fresh.at)} aria-label="Dismiss" className="rounded-md p-1 text-ash-500 hover:bg-white"><X size={14} /></button>
          </motion.div>) : null}
    </AnimatePresence>
  );
}

/** Placeholder rows where new people will appear while research runs. */
export function PeopleSearching() {
  return (
    <div role="status" className="border-t border-line px-5 py-3">
      <div className="mb-2 flex items-center gap-2 text-xs text-ink-700"><Spinner size={11} />Looking for decision-makers…</div>
      {[0, 1].map((i) => <div key={i} className="flex gap-6 py-2"><Skeleton className="h-4 w-32" delay={i * 0.1} /><Skeleton className="h-4 w-40" delay={i * 0.1} /><Skeleton className="h-4 w-44" delay={i * 0.1} /></div>)}
    </div>
  );
}
