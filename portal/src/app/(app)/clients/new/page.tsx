import Link from "next/link";
import { requireUser } from "@/lib/session";
import { createClientAction } from "@/lib/actions";
import { Card, Notice, PageHead } from "@/components/ui";
import { ClientFields } from "../client-form";

export default async function NewClient({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  await requireUser("manager");
  const sp = await searchParams;
  return (
    <>
      <Link href="/clients" className="text-sm text-slate-500 hover:text-slate-800">← Clients</Link>
      <PageHead title="Add a client" sub="A new sports property the agency represents. After saving, you'll see brands that already told us they want its region or sport." />
      <Notice text={sp.notice} ok={sp.ok} />
      <Card><ClientFields action={createClientAction} from="/clients/new" submit="Add client" /></Card>
    </>
  );
}
