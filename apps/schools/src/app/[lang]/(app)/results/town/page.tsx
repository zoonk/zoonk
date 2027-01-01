import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ResultsMenu } from "@/components/results/results-menu";
import { getTownPath, getTownSquarePath, readTownSquare } from "@/components/results/results-path";
import { getResultsTitle } from "@/components/results/results-title";
import { SquareReadout } from "@/components/results/square-readout";
import { TownSquareView } from "@/components/results/town-square-view";
import { findRoundTestPath } from "@/components/rounds/round-links";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getTownSquare } from "@zoonk/core/schools/results/get-results";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { getExtracted, getFormatter } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/results/town">;

export { getResultsMetadata as generateMetadata } from "@/components/results/results-title";

/** From what a grade got in a subject to what it was asked, and the same as a table. */
async function SquareMenu({
  gradeKey,
  mayTake,
  schoolId,
  seesTests,
  source,
  subjectKey,
}: {
  gradeKey: string;
  mayTake: boolean;
  schoolId: string;
  seesTests: boolean;
  source: string;
  subjectKey: string;
}) {
  return (
    <ResultsMenu
      questionsHref={
        seesTests ? await findRoundTestPath({ gradeKey, source, subjectKey }) : undefined
      }
      schoolId={schoolId}
      table={mayTake ? { kind: "town", source, square: { gradeKey, subjectKey } } : null}
    />
  );
}

async function TownSquare({ searchParams }: Pick<Props, "searchParams">) {
  const asked = readTownSquare(await searchParams) ?? notFound();
  const { gradeKey, schoolId, subjectKey } = asked;

  const [t, answer, areas, label, locale, format] = await Promise.all([
    getExtracted(),
    getTownSquare(asked),
    getMyAreas({ schoolId }),
    getResultsTitle(),
    getAppLocale(),
    getFormatter(),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next="/results" />;
  }

  const square = readyOrMissing(answer) ?? notFound();

  const { change, grade, languages, school, schools, share, source, students, subject, test } =
    square;

  const say = (name: typeof grade.name) => readName({ language: locale, languages, name });
  const place = { gradeKey, schoolId, source, subjectKey };

  return (
    <PlaceChildPage
      actions={
        !school && (
          <Suspense fallback={null}>
            <SquareMenu
              gradeKey={gradeKey}
              mayTake={areas.results === "change"}
              schoolId={schoolId}
              seesTests={areas.rounds !== undefined}
              source={source}
              subjectKey={subjectKey}
            />
          </Suspense>
        )
      }
      back={
        school
          ? { href: getTownSquarePath({ ...place, insideId: null }), label: say(subject.name) }
          : { href: getTownPath({ source }), label }
      }
      readout={
        share !== null && (
          <SquareReadout
            under={
              <FactSegments
                facts={[
                  t({
                    description:
                      "What a school's results are counted by: the questions its students got right.",
                    message: "Questions right",
                  }),
                  change ? format.number(change, { signDisplay: "exceptZero" }) : null,
                ]}
              />
            }
            value={format.number(share, { maximumFractionDigits: 0, style: "percent" })}
          />
        )
      }
      subtitle={
        <FactSegments
          facts={[
            school && say(subject.name),
            say(grade.name),
            test?.title,
            students
              ? t("{count, plural, one {# student} other {# students}}", { count: students })
              : null,
          ]}
        />
      }
      title={school ? school.name : say(subject.name)}
    >
      <TownSquareView
        square={square}
        subjectKey={subjectKey}
        toPath={Object.fromEntries(
          schools.map(({ id }) => [id, getTownSquarePath({ ...place, insideId: id })]),
        )}
      />
    </PlaceChildPage>
  );
}

export default async function TownSquarePage({ searchParams }: Props) {
  return (
    <ListPage back={{ href: "/results", label: await getResultsTitle() }}>
      <TownSquare searchParams={searchParams} />
    </ListPage>
  );
}
