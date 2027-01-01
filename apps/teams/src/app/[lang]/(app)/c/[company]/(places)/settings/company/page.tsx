import { CompanyPage } from "@/components/settings/company-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Company") };
}

export default function CompanySettingsPage({
  params,
}: PageProps<"/[lang]/c/[company]/settings/company">) {
  return <CompanyPage params={params} />;
}
