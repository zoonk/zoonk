import { CompanyRootPage } from "@/components/app/company-page";
import { MyToday } from "@/components/today/my-today";
import { getMyPlace } from "@/lib/my-company";
import { getToday } from "@/lib/my-learning";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

async function Today({ params }: Pick<Props, "params">) {
  const { address, name } = await getMyPlace({ params, place: "today" });
  const seen = await getToday(address);

  if (seen.status !== "ready") {
    notFound();
  }

  return <MyToday company={address} companyName={name} {...seen.data} />;
}

export default async function TodayPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage className="gap-10" title={t("Today")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Today params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
