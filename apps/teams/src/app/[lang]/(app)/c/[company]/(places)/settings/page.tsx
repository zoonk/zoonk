import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { SettingsIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/settings">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

async function Settings({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "settings" })]);
  return <EmptyPlace icon={SettingsIcon} title={t("Nothing to set yet")} />;
}

export default async function SettingsPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage title={t("Settings")}>
      <Suspense fallback={null}>
        <Settings params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
