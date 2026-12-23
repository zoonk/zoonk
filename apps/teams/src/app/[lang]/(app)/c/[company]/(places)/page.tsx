import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { SunIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

async function Today({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "today" })]);
  return <EmptyPlace icon={SunIcon} title={t("Nothing for today")} />;
}

export default async function TodayPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage title={t("Today")}>
      <Suspense fallback={null}>
        <Today params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
