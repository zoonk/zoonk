import { CompanyRootPage } from "@/components/app/company-page";
import { ExportButton } from "@/components/results/export-button";
import { Results, isEmpty } from "@/components/results/results";
import { getCompanyPath } from "@/lib/company-paths";
import { getResults } from "@/lib/lead-reads";
import { getMyPlace } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/results">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Results") };
}

async function readSeen(params: Props["params"]) {
  const { address } = await getMyPlace({ params, place: "results" });
  const seen = await getResults(address);
  return { address, seen: seen.status === "ready" ? seen.data : await missing() };
}

async function SeenResults({ params }: Pick<Props, "params">) {
  const [t, { address, seen }] = await Promise.all([getExtracted(), readSeen(params)]);

  return isEmpty(seen) ? (
    <LearnLink
      className={buttonVariants({ className: "self-start", size: "lg" })}
      href={getCompanyPath(address, "/courses")}
    >
      {t({
        description: "A button. Opens a company's courses, to give people the first one.",
        message: "Give a course",
      })}
    </LearnLink>
  ) : (
    <Results company={address} {...seen} />
  );
}

async function Export({ params }: Pick<Props, "params">) {
  const { seen } = await readSeen(params);
  return isEmpty(seen) ? null : <ExportButton />;
}

export default async function ResultsPage({ params }: Props) {
  const t = await getExtracted();
  const title = t("Results");

  return (
    <Suspense
      fallback={
        <CompanyRootPage title={title}>
          <RowsSkeleton />
        </CompanyRootPage>
      }
    >
      <CompanyRootPage action={<Export params={params} />} title={title}>
        <SeenResults params={params} />
      </CompanyRootPage>
    </Suspense>
  );
}
