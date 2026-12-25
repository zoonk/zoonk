import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ExportResults } from "@/components/results/export-results";
import { readMeasure, readTerm } from "@/components/results/results-path";
import { ResultsView } from "@/components/results/results-view";
import { TrainingHours } from "@/components/training/training-hours";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getResults } from "@zoonk/core/schools/results/get-results";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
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

  const { id: schoolId, kind } = current.school;

  if (kind === "network") {
    return <TrainingHours schoolId={schoolId} />;
  }

  const language = await getAppLocale();

  const [answer, words] = await Promise.all([
    getResults({ measure: readMeasure(search), schoolId, termKey: readTerm(search) }),
    getSchoolWords({ language, schoolId }),
  ]);

  const results = readyOrMissing(answer);

  return (
    <div className="flex flex-col gap-12">
      {results ? (
        <ResultsView
          marks={words?.marks ?? ""}
          results={results}
          schoolId={schoolId}
          termLabel={words?.term ?? ""}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing to show yet")}</p>
      )}
      <Suspense fallback={null}>
        <TrainingHours schoolId={schoolId} />
      </Suspense>
    </div>
  );
}

/** The same picture as a table, for whoever may take records out. */
async function Export({ searchParams }: Pick<Props, "searchParams">) {
  const [search, current] = await Promise.all([searchParams, getCurrentSchool()]);

  if (!current?.areas.results || current.areas.exports !== "change") {
    return null;
  }

  const schoolId = current.school.id;

  const answer = await getResults({
    measure: readMeasure(search),
    schoolId,
    termKey: readTerm(search),
  });

  return answer.status === "ready" && answer.data && answer.data.measures.length > 0 ? (
    <ExportResults
      measure={answer.data.measure}
      schoolId={schoolId}
      termKey={answer.data.termKey}
    />
  ) : null;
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
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <Export searchParams={searchParams} />
        </Suspense>
      }
      title={await getTitle()}
    >
      <Suspense fallback={<ResultsSkeleton />}>
        <School searchParams={searchParams} />
      </Suspense>
    </SchoolRootPage>
  );
}
