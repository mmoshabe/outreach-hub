import { redirect } from "next/navigation";
import { login } from "@/lib/actions";
import { currentUser, USERS } from "@/lib/session";
import { Submit } from "@/components/client";

export default async function Login() {
  if (await currentUser()) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <svg width="52" height="36" viewBox="0 0 26 18" aria-hidden className="mx-auto mb-4">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="var(--color-ash-900)" />
            <path d="M13 1v16M1 5.5h3v7H1M25 5.5h-3v7h3" stroke="white" strokeOpacity="0.85" strokeWidth="1" fill="none" />
            <circle cx="13" cy="9" r="3" stroke="white" strokeOpacity="0.85" strokeWidth="1" fill="none" />
          </svg>
          <h1 className="font-serif text-[44px] leading-[1.15] tracking-[-0.015em]">Outreach <em>hub</em></h1>
          <p className="mt-3 text-[17px] leading-[1.4] text-ash-500">Sponsorship outreach for a sports partnerships agency. The data is fictional: choose who to sign in as.</p>
        </div>
        <form action={login} className="space-y-5 rounded-[20px] bg-white p-6 shadow-float">
          <fieldset className="space-y-2">
            <legend className="mb-3 text-[15px] font-[480] text-ash-900">Sign in as</legend>
            {USERS.map((u, i) => (
              <label key={u.id} className="flex cursor-pointer items-center justify-between rounded-full border border-ash-200 px-4 py-2.5 text-[15px] transition-colors hover:border-ash-300 has-checked:border-ash-900 has-focus-visible:border-ash-900">
                <span className="flex items-center gap-2"><input type="radio" name="user" value={u.id} defaultChecked={i === 0} className="accent-ash-900" />{u.name}</span>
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
