import { redirect } from "next/navigation";
import { login } from "@/lib/actions";
import { currentUser, USERS } from "@/lib/session";
import { Submit } from "@/components/client";

export default async function Login() {
  if (await currentUser()) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <svg width="52" height="36" viewBox="0 0 26 18" aria-hidden className="mx-auto mb-4">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="var(--color-turf-600)" />
            <path d="M13 1v16M1 5.5h3v7H1M25 5.5h-3v7h3" stroke="white" strokeOpacity="0.85" strokeWidth="1" fill="none" />
            <circle cx="13" cy="9" r="3" stroke="white" strokeOpacity="0.85" strokeWidth="1" fill="none" />
          </svg>
          <h1 className="font-score text-4xl font-semibold tracking-wide">Outreach hub</h1>
          <p className="mt-2 text-sm text-ash-500">Sponsorship outreach for a sports partnerships agency. The data is fictional: choose who to sign in as.</p>
        </div>
        <form action={login} className="space-y-5 rounded-2xl border border-ash-200 bg-white p-6">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-ash-700">Sign in as</legend>
            {USERS.map((u, i) => (
              <label key={u.id} className="flex cursor-pointer items-center justify-between rounded-lg border border-ash-200 px-3 py-2.5 text-sm transition-colors hover:border-ash-300 has-checked:border-turf-600 has-checked:bg-turf-50 has-focus-visible:ring-3 has-focus-visible:ring-turf-100">
                <span className="flex items-center gap-2"><input type="radio" name="user" value={u.id} defaultChecked={i === 0} className="accent-turf-600" />{u.name}</span>
                <span className="text-xs text-ash-500">{u.role === "manager" ? "Manager" : "Sales rep"}</span>
              </label>
            ))}
          </fieldset>
          <div className="[&>button]:w-full"><Submit pendingText="Signing in…">Sign in</Submit></div>
        </form>
      </div>
    </main>
  );
}
