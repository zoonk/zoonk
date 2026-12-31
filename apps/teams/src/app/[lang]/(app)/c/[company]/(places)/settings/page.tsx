import { CompanyPage } from "@/components/settings/company-page";
import { ListComesFirst } from "@zoonk/learner-web/components/list-detail-split";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

/** The list is the layout's. */
export default function SettingsRootPage({ params }: PageProps<"/[lang]/c/[company]/settings">) {
  return (
    <>
      <ListComesFirst />
      <CompanyPage params={params} />
    </>
  );
}
