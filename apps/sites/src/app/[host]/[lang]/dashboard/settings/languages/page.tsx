import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { LanguageSwitches } from "@/components/dashboard/settings/language-switches";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandPageSettings } from "@zoonk/core/brands/pages/manage";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Languages() {
  const { page } = readyOrMissing(await getBrandPageSettings());

  return (
    <LanguageSwitches
      enabled={page.languages}
      written={page.organization.brandPages.map(({ language }) => language)}
    />
  );
}

export default async function LanguagesPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Languages")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Languages />
      </Suspense>
    </SettingsPage>
  );
}
