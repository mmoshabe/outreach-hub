import Link from "next/link";
import { BarChart3, Bot, CircleUser, ChartLine, LayoutDashboard, Target, Briefcase, Building2, CheckSquare, Home, Inbox, Kanban, Settings, Upload, Users } from "lucide-react";
import { logout } from "@/lib/actions";
import { requireUser } from "@/lib/session";
import { NavLink } from "@/components/client";
import { JumpTo, WorkspaceMenu } from "@/components/shell";
import { TopProgress } from "@/components/progress";
import { Suspense } from "react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const manager = user.role === "manager";
  const work = [
    { href: "/", label: "Home", icon: Home, exact: true },
    ...(user.rep ? [{ href: `/people/${encodeURIComponent(user.rep)}`, label: "My page", icon: CircleUser, exact: false }] : []),
    { href: "/metrics", label: "Metrics", icon: ChartLine },
    { href: "/reports", label: "Reports", icon: LayoutDashboard },
    { href: "/clients", label: "Clients", icon: Briefcase },
    { href: "/brands", label: "Brands", icon: Building2 },
    { href: "/contacts", label: "Contacts", icon: Users },
    { href: "/deals", label: "Deals", icon: Kanban },
    { href: "/inbox", label: "Outreach inbox", icon: Inbox },
    { href: "/tasks", label: "Tasks", icon: CheckSquare },
    { href: "/import", label: "Import contacts", icon: Upload },
  ];
  const admin = [
    ...(manager ? [{ href: "/team", label: "Team view", icon: BarChart3 }] : []),
    { href: "/targets", label: "Targets", icon: Target },
    { href: "/settings", label: manager ? "Settings" : "Targeting criteria", icon: Settings },
    { href: "/automations", label: "Automations", icon: Bot },
  ];
  const jump = [...work, ...admin].map((n) => ({ href: n.href, label: n.label, icon: <n.icon aria-hidden /> }));
  return (
    <div className="flex h-dvh bg-ash-100 text-ash-900">
      <Suspense><TopProgress /></Suspense>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-ash-900 focus:px-4 focus:py-2 focus:text-sm focus:text-white">Skip to content</a>
      <aside className="hidden w-[226px] shrink-0 flex-col px-2.5 pb-3 pt-2.5 lg:flex">
        <div className="mb-3 flex items-center justify-between gap-1 pl-0.5">
          <WorkspaceMenu name={user.name} role={manager ? "Manager" : "Sales rep"} logout={logout} settingsHref="/settings" />
          <JumpTo items={jump} />
        </div>
        <nav aria-label="Main" className="space-y-px">{work.map((n) => <NavLink key={n.href} href={n.href} exact={n.exact}><n.icon aria-hidden />{n.label}</NavLink>)}</nav>
        <div className="mb-1 mt-5 px-2 text-sm text-ash-500">{manager ? "Manage" : "Team"}</div>
        <nav aria-label={manager ? "Manage" : "Team"} className="space-y-px">{admin.map((n) => <NavLink key={n.href} href={n.href}><n.icon aria-hidden />{n.label}</NavLink>)}</nav>
        <div className="mt-auto flex items-center gap-2 px-0.5">
          <Link href="/automations" aria-label="How it works" title="How it works" className="flex size-7 items-center justify-center rounded-full text-xs font-[520] text-ash-600 ring-1 ring-inset ring-line transition-colors hover:bg-fill">?</Link>
          <span title="Fictional demo data. Everything is stored in Salesforce, and no email is ever sent without you." className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#f2edfc] px-3 text-sm font-[450] text-[#6c49bb]">Demo data<span aria-hidden className="flex size-3.5 items-center justify-center rounded-full bg-[#6c49bb] text-[9px] font-bold text-white">i</span></span>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col lg:py-[7px] lg:pr-[7px]">
        <div className="flex items-center gap-1 border-b border-line bg-white px-3 py-2 lg:hidden">
          <WorkspaceMenu name={user.name} role={manager ? "Manager" : "Sales rep"} logout={logout} settingsHref="/settings" />
          <nav className="ml-auto flex gap-0.5">{[...work, ...admin].slice(0, 6).map((n) => <Link key={n.href} href={n.href} className="flex size-8 items-center justify-center rounded-md text-ash-600 hover:bg-fill" title={n.label} aria-label={n.label}><n.icon size={16} aria-hidden /></Link>)}</nav>
          <JumpTo items={jump} />
        </div>
        <main id="main" className="min-h-0 flex-1 overflow-y-auto bg-white lg:rounded-xl lg:shadow-panel">
          <div className="mx-auto max-w-[1180px] px-6 pb-16">{children}</div>
        </main>
      </div>
    </div>
  );
}
