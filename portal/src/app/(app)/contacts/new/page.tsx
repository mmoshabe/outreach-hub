import { requireUser } from "@/lib/session";
import { query } from "@/lib/salesforce";
import { createContactAction } from "@/lib/actions";
import { Card, Notice, PageHead } from "@/components/ui";
import { ContactFields } from "../contact-form";

export default async function NewContact({ searchParams }: { searchParams: Promise<{ brand?: string; notice?: string; ok?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const brands = await query<{ Id: string; Name: string }>("SELECT Id, Name FROM Account WHERE Prospect_Score__c != null ORDER BY Name LIMIT 2000");
  return (
    <>
      <PageHead title="Add a contact" back={{ href: "/contacts", label: "Contacts" }} />
      <Notice text={sp.notice} ok={sp.ok} />
      <Card><ContactFields brands={brands} brandId={sp.brand} action={createContactAction} from="/contacts/new" submit="Add contact" /></Card>
    </>
  );
}
