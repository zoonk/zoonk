import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { NoResults } from "@/components/results/no-results";
import { ResultsMenu } from "@/components/results/results-menu";
import {
  isUse,
  readMeasure,
  readMonth,
  readSource,
  readTerm,
} from "@/components/results/results-path";
import { getResultsTitle } from "@/components/results/results-title";
import { ResultsView } from "@/components/results/results-view";
import { TownView } from "@/components/results/town-view";
import { UsageView } from "@/components/results/usage-view";
import { NewRound } from "@/components/rounds/new-round";
import { RoundCovers } from "@/components/rounds/round-covers";
import { RoundKeys } from "@/components/rounds/round-links";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import {
  getResults,
  getTownResults,
  getTownUse,
  getUse,
} from "@zoonk/core/schools/results/get-results";
import { getTownTests } from "@zoonk/core/schools/rounds/town-tests";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/results">;

const SKELETON_ROWS = 5;

export { getResultsMetadata as generateMetadata } from "@/components/results/results-title";

/** The tests many classes are taking now and how many gave them, for whoever gives them. */
async function Running({ schoolId }: { schoolId: string }) {
  const current = await getCurrentSchool();
  const tests = current?.areas.rounds ? (await getTownTests(schoolId)).tests : [];
  return tests.length > 0 && <RoundCovers tests={tests} />;
}

/** Starts a test for many classes, for whoever may give one. */
async function New() {
  const current = await getCurrentSchool();

  return (
    current?.areas.rounds === "change" && (
      <NewRound schoolId={current.school.id} timeZone={current.school.timeZone} />
    )
  );
}

/** How much students do, for whoever reads the school's results or the town's. */
async function Usage({
  isTown,
  month,
  schoolId,
}: {
  isTown: boolean;
  month: string | null;
  schoolId: string;
}) {
  const use = readyOrMissing(
    await (isTown ? getTownUse({ insideId: null, month, schoolId }) : getUse({ month, schoolId })),
  );

  return use ? (
    <UsageView isTown={isTown} learningPath="/results" schoolId={schoolId} use={use} />
  ) : (
    <NoResults />
  );
}

async function School({ searchParams }: Pick<Props, "searchParams">) {
  const [search, person, current] = await Promise.all([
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

  if (isUse(search)) {
    return <Usage isTown={kind === "network"} month={readMonth(search)} schoolId={schoolId} />;
  }

  if (kind === "network") {
    const town = readyOrMissing(await getTownResults({ schoolId, source: readSource(search) }));

    return (
      <div className="flex flex-col gap-9">
        <Suspense fallback={null}>
          <Running schoolId={schoolId} />
        </Suspense>
        {current.areas.rounds && (
          <Suspense fallback={null}>
            <RoundKeys source={town.source} />
          </Suspense>
        )}
        <TownView results={town} schoolId={schoolId} />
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
    <div className="flex flex-col gap-9">
      <Suspense fallback={null}>
        <Running schoolId={schoolId} />
      </Suspense>
      {results ? (
        <ResultsView
          marks={words?.marks ?? ""}
          results={results}
          schoolId={schoolId}
          termLabel={words?.term ?? ""}
        />
      ) : (
        <NoResults />
      )}
    </div>
  );
}

/** The same as a spreadsheet, for whoever may take the numbers out, and how long teachers learned. */
async function Menu({ searchParams }: Pick<Props, "searchParams">) {
  const [search, current] = await Promise.all([searchParams, getCurrentSchool()]);

  if (!current?.areas.results) {
    return null;
  }

  const { id: schoolId, kind } = current.school;
  const mayTake = current.areas.results === "change";

  if (kind === "network") {
    const town = await getTownResults({ schoolId, source: readSource(search) });

    return (
      <ResultsMenu
        hasTraining
        report={
          mayTake && town.status === "ready"
            ? { of: "town", schoolId, source: town.data.source, square: null }
            : null
        }
      />
    );
  }

  const answer = await getResults({
    measure: readMeasure(search),
    schoolId,
    termKey: readTerm(search),
  });

  const results = answer.status === "ready" ? answer.data : null;

  return (
    <ResultsMenu
      hasTraining
      report={mayTake && results ? { of: "school", schoolId, termKey: results.termKey } : null}
    />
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
    <SchoolRootPage
      action={
        <div className="flex items-center gap-2">
          <Suspense fallback={null}>
            <New />
          </Suspense>
          <Suspense fallback={null}>
            <Menu searchParams={searchParams} />
          </Suspense>
        </div>
      }
      title={await getResultsTitle()}
    >
      <Suspense fallback={<ResultsSkeleton />}>
        <School searchParams={searchParams} />
      </Suspense>
    </SchoolRootPage>
  );
}
