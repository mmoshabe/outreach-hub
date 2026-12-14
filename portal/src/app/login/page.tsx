import { redirect } from "next/navigation";
import { login } from "@/lib/actions";
import { currentUser, listUsers } from "@/lib/session";
import { Submit } from "@/components/client";

export default async function Login() {
  if (await currentUser()) redirect("/");
  const USERS = await listUsers();
  return (
    <main className="flex min-h-screen items-center justify-center bg-ash-100 p-6">
      <div className="w-full max-w-[360px]">
        <div className="mb-6 text-center">
          <span aria-hidden className="mx-auto mb-4 flex size-10 items-center justify-center rounded-[10px] bg-tint text-lg font-[520] text-ink-700">O</span>
          <h1 className="text-[22px] font-[520] leading-7 tracking-[-0.01em]">Sign in to Outreach hub</h1>
          <p className="mt-1.5 text-sm text-ash-500">Sponsorship outreach for a sports partnerships agency. The data is fictional: choose who to sign in as.</p>
        </div>
        <form action={login} className="rounded-xl bg-white p-4 shadow-panel">
          <fieldset>
            <legend className="mb-2 px-1 text-xs font-[450] text-ash-500">Sign in as</legend>
            <div className="space-y-0.5">
              {USERS.map((u, i) => (
                <label key={u.id} className="flex h-9 cursor-pointer items-center justify-between rounded-[10px] px-2.5 text-sm transition-colors hover:bg-fill has-checked:bg-tint has-focus-visible:shadow-focus">
                  <span className="flex items-center gap-2.5">
                    <input type="radio" name="user" value={u.id} defaultChecked={i === 0} className="sr-only" />
                    <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-ash-900 text-[11px] font-[520] text-white">{u.name.slice(0, 1)}</span>
                    <span className="font-[450] text-ash-900">{u.name}</span>
                  </span>
                  <span className="text-xs text-ash-500">{u.role === "manager" ? "Manager" : "Sales rep"}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 [&>button]:w-full"><Submit pendingText="Signing in…">Continue</Submit></div>
        </form>
      </div>
    </main>
  );
}
