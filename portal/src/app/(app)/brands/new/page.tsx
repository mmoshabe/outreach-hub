import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/settings";
import { createBrandAction } from "@/lib/actions";
import { Card, Notice, PageHead } from "@/components/ui";
import { BrandFields } from "../brand-form";

export default async function NewBrand({ searchParams }: { searchParams: Promise<{ notice?: string; ok?: string }> }) {
  await requireUser();
  const [{ notice, ok }, settings] = await Promise.all([searchParams, loadSettings()]);
  return (
    <>
      <PageHead title="Add a brand" sub="Found a brand yourself? Add it to the shared list so the whole team sees it, and nobody else approaches it twice." back={{ href: "/brands", label: "Brands" }} />
      <Notice text={notice} ok={ok} />
      <Card><BrandFields settings={settings} action={createBrandAction} from="/brands/new" submit="Add to the shared list" /></Card>
    </>
  );
}
