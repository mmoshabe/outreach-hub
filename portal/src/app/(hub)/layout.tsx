import Link from "next/link";
import { logout } from "@/lib/actions";
import { requireUser } from "@/lib/session";

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const nav = [
    { href: "/", label: "Brands" },
    { href: "/outreach", label: user.role === "manager" ? "All outreach" : "My outreach" },
    ...(user.role === "manager" ? [{ href: "/team", label: "Team view" }] : []),
    { href: "/import", label: "Import contacts" },
  ];
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <Link href="/" className="flex items-center gap-2 font-semibold"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-sm text-white">O</span>Outreach hub</Link>
          <nav className="flex flex-1 gap-1 text-sm">
            {nav.map((n) => <Link key={n.href} href={n.href} className="rounded-md px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900">{n.label}</Link>)}
          </nav>
          <form action={logout} className="flex items-center gap-3 text-sm">
            <span className="text-slate-600">{user.name} <span className="text-slate-400">· {user.role === "manager" ? "manager" : "rep"}</span></span>
            <button className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900">Switch user</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-slate-400">Demo with fictional contacts. Data lives in Salesforce; automation runs in n8n; drafts are never sent automatically.</footer>
    </div>
  );
}
