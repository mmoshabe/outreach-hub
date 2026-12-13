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
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-ash-900 focus:px-4 focus:py-2 focus:text-sm focus:text-white">Skip to content</a>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-white px-4 py-6 lg:flex">
        <Link href="/" className="mb-9 flex items-center gap-2.5 px-3.5"><PitchMark /><span className="font-serif text-[23px] leading-none tracking-[-0.015em] text-ash-900">Outreach hub</span></Link>
        <nav aria-label="Main" className="space-y-px">{work.map((n) => <NavLink key={n.href} href={n.href} exact={n.exact}><n.icon size={16} aria-hidden />{n.label}</NavLink>)}</nav>
        <div className="mb-2 mt-8 px-3.5 text-sm text-ash-400">{manager ? "Manage" : "Team"}</div>
        <nav aria-label={manager ? "Manage" : "Team"} className="space-y-px">{admin.map((n) => <NavLink key={n.href} href={n.href}><n.icon size={16} aria-hidden />{n.label}</NavLink>)}</nav>
        <p className="mt-auto px-3.5 text-[13px] leading-relaxed text-ash-400">Fictional demo data. Everything is stored in Salesforce, and no email is ever sent without you.</p>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 bg-white/85 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-8">
            <form action={searchAction} className="relative max-w-md flex-1">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash-400" />
              <input name="q" type="search" aria-label="Search" autoComplete="off" placeholder="Search brands, people, deals…" className="w-full rounded-full border border-transparent bg-ash-100 py-2 pl-10 pr-4 text-[15px] transition-colors placeholder:text-ash-400 hover:bg-ash-200/70 focus:border-ash-900 focus:bg-white focus:outline-none" />
            </form>
            <nav className="flex gap-1 text-sm lg:hidden">{[...work, ...admin].slice(0, 6).map((n) => <Link key={n.href} href={n.href} className="rounded-full px-2 py-1.5 text-ash-600 hover:bg-ash-100" title={n.label} aria-label={n.label}><n.icon size={16} aria-hidden /></Link>)}</nav>
            <form action={logout} className="ml-auto flex items-center gap-3 text-sm">
              <span className="flex items-center gap-2"><span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-peach text-sm font-medium text-sienna">{user.name.slice(0, 1)}</span><span className="hidden leading-tight sm:block"><span className="block text-[15px] font-[480] text-ash-900">{user.name}</span><span className="block text-[13px] text-ash-500">{manager ? "Manager" : "Sales rep"}</span></span></span>
              <button className="rounded-full border border-ash-900 px-4 py-1.5 text-[15px] text-ash-900 transition-colors hover:bg-ash-900/5">Switch user</button>
            </form>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1200px] px-8 pb-20 pt-8">{children}</main>
      </div>
    </div>
  );
}

/** A football pitch from above: halfway line and centre circle. */
function PitchMark() {
  return (
    <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden className="shrink-0">
      <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="var(--color-ash-900)" />
      <path d="M13 1v16M1 5.5h3v7H1M25 5.5h-3v7h3" stroke="white" strokeOpacity="0.85" strokeWidth="1.2" fill="none" />
      <circle cx="13" cy="9" r="3" stroke="white" strokeOpacity="0.85" strokeWidth="1.2" fill="none" />
    </svg>
  );
}
