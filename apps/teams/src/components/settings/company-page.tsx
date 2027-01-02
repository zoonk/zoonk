import { getSettings } from "@/lib/reads";
import { companyFactsSchema } from "@zoonk/core/teams/company/company-facts";
import { getExtracted } from "next-intl/server";
import { CompanySettings } from "./company-settings";
import { SettingsPage } from "./settings-page";

/** The first of Settings, which also opens by itself beside the list. */
export async function CompanyPage({ params }: { params: Promise<{ company: string }> }) {
  const t = await getExtracted();

  return (
    <SettingsPage
      params={params}
      render={async ({ address }) => {
        const { logo, wordsItAvoids, wordsItUses, ...saved } = await getSettings(address);

        return (
          <CompanySettings
            company={address}
            facts={companyFactsSchema.strip().parse(saved)}
            logo={logo}
            wordsItAvoids={wordsItAvoids}
            wordsItUses={wordsItUses}
          />
        );
      }}
      title={t("Company")}
    />
  );
}
