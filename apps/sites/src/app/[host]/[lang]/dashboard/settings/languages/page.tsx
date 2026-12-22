import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { LanguageSwitches } from "@/components/dashboard/settings/language-switches";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandLanguages } from "@zoonk/core/brands/pages/get-brand-languages";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Languages() {
  const { asked, offered, written } = readyOrMissing(await getBrandLanguages());
  return <LanguageSwitches asked={asked} enabled={offered} written={written} />;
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
