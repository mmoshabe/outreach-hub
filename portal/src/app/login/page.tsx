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
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">O</div>
          <h1 className="text-xl font-semibold">Outreach hub</h1>
          <p className="mt-1 text-sm text-slate-500">Demo with fictional contacts. Pick who you are.</p>
        </div>
        <form action={login} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-slate-700">Sign in as</legend>
            {USERS.map((u, i) => (
              <label key={u.id} className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm has-checked:border-indigo-500 has-checked:bg-indigo-50">
                <span className="flex items-center gap-2"><input type="radio" name="user" value={u.id} defaultChecked={i === 0} className="accent-indigo-600" />{u.name}</span>
                <span className="text-xs text-slate-500">{u.role === "manager" ? "Manager" : "Sales rep"}</span>
              </label>
            ))}
          </fieldset>
          <div className="[&>button]:w-full"><Submit pendingText="Signing in…">Sign in</Submit></div>
        </form>
      </div>
    </main>
  );
}
