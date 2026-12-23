import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { ChartColumnIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/results">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Results") };
}

async function Results({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "results" })]);
  return <EmptyPlace icon={ChartColumnIcon} title={t("No results yet")} />;
}

export default async function ResultsPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage title={t("Results")}>
      <Suspense fallback={null}>
        <Results params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
