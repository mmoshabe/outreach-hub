"use client";
import { useActionState, useState } from "react";
import { previewImportAction, runImportAction, type PreviewState } from "@/lib/actions";
import { Badge, inputCls } from "@/components/ui";
import { Submit } from "@/components/client";

const SAMPLE = "name,title,email,brand_domain\nAna Ribeiro,Chief Marketing Officer,ana@lumiopay.example,lumiopay.example\nJo Bloggs,Marketing Manager,jo@lumiopay.example,lumiopay.example";

export function ImportClient() {
  const [csv, setCsv] = useState("");
  const [preview, previewAction] = useActionState<PreviewState, FormData>(previewImportAction, {});
  const [result, importAction] = useActionState<PreviewState, FormData>(runImportAction, {});
  const rows = preview.rows ?? [];
  const todo = rows.filter((r) => r.status !== "skip");
  const onFile = async (f?: File) => { if (f) setCsv(await f.text()); };
  return (
    <div className="space-y-6">
      <form action={previewAction} className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
            Upload CSV<input type="file" accept=".csv,.tsv,.txt,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <span className="text-sm text-slate-500">or paste below (from Excel, Google Sheets or your enrichment tool)</span>
          <button type="button" onClick={() => setCsv(SAMPLE)} className="ml-auto text-sm text-indigo-600 hover:underline">Show an example</button>
        </div>
        <textarea name="csv" value={csv} onChange={(e) => setCsv(e.target.value)} rows={8} placeholder={SAMPLE} className={`${inputCls} font-mono text-xs`} />
        <p className="text-xs text-slate-500">Columns are recognised by their header: name (or first name + last name), title, email, phone, and the brand&apos;s website or domain. If there is no domain column, the email&apos;s domain is used.</p>
        <Submit variant="secondary" pendingText="Checking…">Check the file</Submit>
      </form>
      {preview.error && <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{preview.error}</div>}
      {rows.length > 0 && !result.done && (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <Badge tone="green">{rows.filter((r) => r.status === "import").length} new</Badge>
            <Badge tone="blue">{rows.filter((r) => r.status === "update").length} to update</Badge>
            <Badge tone="grey">{rows.filter((r) => r.status === "skip").length} skipped</Badge>
          </div>
          <div className="max-h-[28rem] overflow-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm"><thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Person</th><th className="px-3 py-2">Title</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Brand</th><th className="px-3 py-2">What will happen</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{rows.map((r) => (
                <tr key={r.line} className={r.status === "skip" ? "text-slate-400" : ""}><td className="px-3 py-2">{r.line}</td><td className="px-3 py-2">{[r.first, r.last].filter(Boolean).join(" ") || "—"}</td><td className="px-3 py-2">{r.title || "—"}</td><td className="px-3 py-2">{r.email || "—"}</td><td className="px-3 py-2">{r.brandName ?? r.domain ?? "—"}</td>
                  <td className="px-3 py-2"><Badge tone={r.status === "import" ? "green" : r.status === "update" ? "blue" : "grey"}>{r.status === "import" ? "Import" : r.status === "update" ? "Update" : "Skip"}</Badge> <span className="text-xs">{r.reason}</span></td></tr>))}</tbody></table>
          </div>
          {todo.length > 0 && <form action={importAction} className="mt-4"><input type="hidden" name="rows" value={JSON.stringify(rows)} />
            <Submit pendingText="Importing…">Import {todo.length} decision-maker{todo.length === 1 ? "" : "s"} into Salesforce</Submit></form>}
        </div>
      )}
      {result.error && <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{result.error}</div>}
      {result.done && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          ✓ {result.done.saved} contact{result.done.saved === 1 ? "" : "s"} saved to Salesforce.{result.done.errors.length > 0 && <> {result.done.errors.length} failed: {result.done.errors.join("; ")}</>}
          <a href="/import" className="ml-3 font-medium underline">Import another file</a>
        </div>
      )}
    </div>
  );
}
