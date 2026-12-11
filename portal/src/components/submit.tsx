"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function Submit({ children, variant = "primary", pendingText = "Working…" }: { children: ReactNode; variant?: "primary" | "secondary"; pendingText?: string }) {
  const { pending } = useFormStatus();
  const style = variant === "primary"
    ? "bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-indigo-400"
    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:text-slate-400";
  return <button type="submit" disabled={pending} className={`rounded-lg px-3.5 py-2 text-sm font-medium shadow-sm transition ${style}`}>{pending ? pendingText : children}</button>;
}
