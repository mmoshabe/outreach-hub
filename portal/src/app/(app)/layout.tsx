import Link from "next/link";
import { BarChart3, Bot, Briefcase, Building2, CheckSquare, Home, Inbox, Kanban, Search, Settings, Upload, Users } from "lucide-react";
import { logout, searchAction } from "@/lib/actions";
import { requireUser } from "@/lib/session";
import { NavLink } from "@/components/client";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const manager = user.role === "manager";
  const work = [
    { href: "/", label: "Home", icon: Home, exact: true },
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
    { href: "/settings", label: manager ? "Settings" : "Targeting criteria", icon: Settings },
    { href: "/automations", label: "Automations", icon: Bot },
  ];
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-4 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-3 font-semibold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm text-white">O</span>Outreach hub</Link>
        <nav className="space-y-0.5">{work.map((n) => <NavLink key={n.href} href={n.href} exact={n.exact}><n.icon size={16} />{n.label}</NavLink>)}</nav>
        <div className="mb-1 mt-6 px-3 text-xs font-medium uppercase tracking-wide text-slate-400">{manager ? "Manage" : "Team"}</div>
        <nav className="space-y-0.5">{admin.map((n) => <NavLink key={n.href} href={n.href}><n.icon size={16} />{n.label}</NavLink>)}</nav>
        <div className="mt-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Demo with fictional contacts. Data lives in Salesforce; drafts are never sent automatically.</div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="flex items-center gap-4 px-6 py-3">
            <form action={searchAction} className="relative max-w-md flex-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input name="q" placeholder="Search brands, people, deals…" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100" />
            </form>
            <nav className="flex gap-1 text-sm lg:hidden">{[...work, ...admin].slice(0, 6).map((n) => <Link key={n.href} href={n.href} className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100" title={n.label}><n.icon size={16} /></Link>)}</nav>
            <form action={logout} className="ml-auto flex items-center gap-3 text-sm">
              <span className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">{user.name.slice(0, 1)}</span><span className="hidden sm:inline"><span className="font-medium text-slate-800">{user.name}</span> <span className="text-slate-400">· {manager ? "Manager" : "Sales rep"}</span></span></span>
              <button className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900">Switch user</button>
            </form>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
