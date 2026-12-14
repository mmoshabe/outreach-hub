"use client";
import { motion, AnimatePresence } from "motion/react";
import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

/** A grey block that gently pulses while data loads. */
export function Skeleton({ className = "", delay = 0 }: { className?: string; delay?: number }) {
  return (
    <motion.div aria-hidden className={`rounded-md bg-ash-200/70 ${className}`}
      initial={{ opacity: 0.45 }} animate={{ opacity: [0.45, 0.9, 0.45] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut", delay }} />
  );
}

/** Spinning ring for buttons and inline "working" states. */
export function Spinner({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <motion.span aria-hidden className={`inline-block shrink-0 rounded-full border-[1.5px] border-current border-r-transparent ${className}`}
      style={{ width: size, height: size }} animate={{ rotate: 360 }} transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }} />
  );
}

/** Whole-page placeholder shown while a page's data loads (route loading state and filter changes). */
export function PageSkeleton({ variant = "page" }: { variant?: "page" | "table" | "chart" }) {
  return (
    <div role="status" aria-live="polite" className="pt-6">
      <span className="sr-only">Loading…</span>
      <div className="mb-3 flex items-center gap-2 text-sm text-ash-500"><Spinner size={12} />Loading…</div>
      <Skeleton className="mb-2 h-7 w-64" />
      <Skeleton className="mb-6 h-4 w-96 max-w-full" delay={0.1} />
      {variant !== "table" && (
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="rounded-xl border border-line p-4"><Skeleton className="mb-3 h-3 w-24" delay={i * 0.08} /><Skeleton className="h-6 w-14" delay={i * 0.08} /></div>)}
        </div>
      )}
      {variant !== "table" && <div className="mb-6 rounded-xl border border-line p-4"><Skeleton className="mb-4 h-4 w-40" /><Skeleton className="h-52 w-full" delay={0.15} /></div>}
      <div className="rounded-xl border border-line">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-0">
            <Skeleton className="h-4 w-1/3" delay={i * 0.06} /><Skeleton className="h-4 w-1/5" delay={i * 0.06} /><Skeleton className="ml-auto h-4 w-16" delay={i * 0.06} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Fades content in when it arrives. */
export function FadeIn({ children, className }: { children: ReactNode; className?: string }) {
  return <motion.div className={className} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }}>{children}</motion.div>;
}

/** Inside a <Link>: a small spinner while that link's page loads. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <AnimatePresence>
      {pending && <motion.span className="ml-auto text-ash-400" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Spinner size={12} /></motion.span>}
    </AnimatePresence>
  );
}
