import { LanguageSwitches } from "@/components/dashboard/settings/language-switches";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandLanguages } from "@zoonk/core/brands/pages/get-brand-languages";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Languages() {
  const { asked, offered, written } = readyOrMissing(await getBrandLanguages());
  return <LanguageSwitches asked={asked} enabled={offered} written={written} />;
}

export default async function LanguagesPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      title={t({
        description: "[language-list] The languages a company's page is in.",
        id: "languageList",
        message: "Languages",
      })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Languages />
      </Suspense>
    </SettingsPage>
  );
}
