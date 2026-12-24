import { CompanyRootPage } from "@/components/app/company-page";
import { ExportButton } from "@/components/results/export-button";
import { Results } from "@/components/results/results";
import { getResults } from "@/lib/lead-reads";
import { getMyPlace } from "@/lib/my-company";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/results">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Results") };
}

async function SeenResults({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "results" });
  const seen = await getResults(address);

  if (seen.status !== "ready") {
    notFound();
  }

  return <Results company={address} {...seen.data} />;
}

export default async function ResultsPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      action={
        <Suspense fallback={null}>
          <ExportButton />
        </Suspense>
      }
      className="gap-10"
      title={t("Results")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <SeenResults params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
