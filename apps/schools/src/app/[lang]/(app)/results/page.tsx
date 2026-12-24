import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { readMeasure, readTerm } from "@/components/results/results-path";
import { ResultsView } from "@/components/results/results-view";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getResults } from "@zoonk/core/schools/results/get-results";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/results">;

const SKELETON_ROWS = 5;

async function getTitle() {
  const t = await getExtracted();
  return t({ description: "How the whole school is doing.", message: "Results" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function School({ searchParams }: Pick<Props, "searchParams">) {
  const [t, search, person, current] = await Promise.all([
    getExtracted(),
    searchParams,
    getSignedInPerson(),
    getCurrentSchool(),
  ]);

  if (!person) {
    return <SignInGate next="/results" />;
  }

  if (!current?.areas.results) {
    notFound();
  }

  const schoolId = current.school.id;

  const results = readyOrMissing(
    await getResults({ measure: readMeasure(search), schoolId, termKey: readTerm(search) }),
  );

  return results ? (
    <ResultsView
      canExport={current.areas.exports === "change"}
      results={results}
      schoolId={schoolId}
    />
  ) : (
    <p className="text-muted-foreground text-sm">{t("Nothing to show this term yet")}</p>
  );
}

function ResultsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <Skeleton className="h-7 w-64 rounded-md" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton className="h-16 w-full rounded-lg" key={index} />
        ))}
      </div>
    </div>
  );
}

export default async function ResultsPage({ searchParams }: Props) {
  return (
    <SchoolRootPage title={await getTitle()}>
      <Suspense fallback={<ResultsSkeleton />}>
        <School searchParams={searchParams} />
      </Suspense>
    </SchoolRootPage>
  );
}
