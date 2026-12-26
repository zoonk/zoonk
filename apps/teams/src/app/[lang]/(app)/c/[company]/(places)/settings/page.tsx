import { CompanyRootPage } from "@/components/app/company-page";
import { ListRowsSkeleton } from "@/components/people/list-rows-skeleton";
import { SettingsList } from "@/components/settings/settings-list";
import { getMyPlace } from "@/lib/my-company";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/settings">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

async function Settings({ params }: Pick<Props, "params">) {
  const company = await getMyPlace({ params, place: "settings" });
  return <SettingsList company={company} />;
}

export default async function SettingsRootPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage measure="column" title={t("Settings")}>
      <Suspense fallback={<ListRowsSkeleton face={false} />}>
        <Settings params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
