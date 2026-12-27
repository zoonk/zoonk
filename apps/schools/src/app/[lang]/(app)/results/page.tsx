import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ExportResults, ExportTown } from "@/components/results/export-results";
import { readMeasure, readSource, readTerm } from "@/components/results/results-path";
import { ResultsView } from "@/components/results/results-view";
import { TownView } from "@/components/results/town-view";
import { TrainingHours } from "@/components/training/training-hours";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getResults, getTownResults } from "@zoonk/core/schools/results/get-results";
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
    const town = readyOrMissing(await getTownResults({ schoolId, source: readSource(search) }));

    return (
      <div className="flex flex-col gap-12">
        <TownView results={town} schoolId={schoolId} />
        <Suspense fallback={null}>
          <TrainingHours schoolId={schoolId} />
        </Suspense>
      </div>
    );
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

/** The same picture as a table, for whoever may take the numbers out. */
async function Export({ searchParams }: Pick<Props, "searchParams">) {
  const [search, current] = await Promise.all([searchParams, getCurrentSchool()]);

  if (current?.areas.results !== "change") {
    return null;
  }

  const { id: schoolId, kind } = current.school;

  if (kind === "network") {
    const town = await getTownResults({ schoolId, source: readSource(search) });

    return town.status === "ready" && town.data.cells.length > 0 ? (
      <ExportTown schoolId={schoolId} source={town.data.source} />
    ) : null;
  }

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
