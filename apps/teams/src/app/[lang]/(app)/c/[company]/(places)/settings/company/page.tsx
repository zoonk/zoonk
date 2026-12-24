import { CompanySettings } from "@/components/settings/company-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { getSettings } from "@/lib/reads";
import { companyFactsSchema } from "@zoonk/core/teams/company/company-facts";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/company">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Company") };
}

export default async function CompanySettingsPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      measure="column"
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
