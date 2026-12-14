"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";

/** A thin bar across the top while any page, filter or tab is loading. Starts on same-site link clicks and GET form
 *  submits; finishes when the URL changes (or after 15 s, so it never sticks). */
export function TopProgress() {
  const path = usePathname(), search = useSearchParams();
  const [busy, setBusy] = useState(false);
  const url = `${path}?${search}`;

  useEffect(() => { setBusy(false); }, [url]); // eslint-disable-line react-hooks/set-state-in-effect

  useEffect(() => {
    const here = () => `${location.pathname}${location.search}`;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin === location.origin && `${u.pathname}${u.search}` !== here()) setBusy(true);
    };
    const onSubmit = (e: SubmitEvent) => { if (!e.defaultPrevented) setBusy(true); }; // GET filters and server actions both navigate
    const onRowNav = () => setBusy(true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit);
    window.addEventListener("app:navigate", onRowNav);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("submit", onSubmit); window.removeEventListener("app:navigate", onRowNav); };
  }, []);

  useEffect(() => { if (!busy) return; const t = setTimeout(() => setBusy(false), 15000); return () => clearTimeout(t); }, [busy]);

  return (
    <AnimatePresence>
      {busy && (
        <motion.div key="bar" role="progressbar" aria-label="Loading" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden"
          initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3, delay: 0.1 } }}>
          <motion.div className="h-full bg-ink-500 shadow-[0_0_8px_#5695f1]" initial={{ width: "0%" }} animate={{ width: ["0%", "45%", "75%", "90%"] }}
            exit={{ width: "100%", transition: { duration: 0.15 } }} transition={{ duration: 6, times: [0, 0.1, 0.4, 1], ease: "easeOut" }} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
