import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ExportTown } from "@/components/results/export-results";
import { getTownPath, getTownSquarePath, readTownSquare } from "@/components/results/results-path";
import { TownReadout } from "@/components/results/square-readout";
import { TownSquareView } from "@/components/results/town-square-view";
import { RoundQuestions } from "@/components/rounds/round-links";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getTownSquare } from "@zoonk/core/schools/results/get-results";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/results/town">;

async function getBackLabel() {
  const t = await getExtracted();
  return t({ description: "How the whole school is doing.", message: "Results" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getBackLabel() };
}

async function TownSquare({ searchParams }: Pick<Props, "searchParams">) {
  const asked = readTownSquare(await searchParams) ?? notFound();
  const { gradeKey, schoolId, subjectKey } = asked;

  const [answer, areas, label, locale] = await Promise.all([
    getTownSquare(asked),
    getMyAreas({ schoolId }),
    getBackLabel(),
    getAppLocale(),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next="/results" />;
  }

  const square = readyOrMissing(answer) ?? notFound();
  const { change, grade, languages, school, schools, share, source, subject } = square;
  const say = (name: typeof grade.name) => readName({ language: locale, languages, name });
  const place = { gradeKey, schoolId, source, subjectKey };

  return (
    <PlaceChildPage
      actions={
        !school && (
          <>
            <Suspense fallback={null}>
              {areas.rounds && (
                <RoundQuestions gradeKey={gradeKey} source={source} subjectKey={subjectKey} />
              )}
            </Suspense>
            {areas.results === "change" && (
              <ExportTown schoolId={schoolId} source={source} square={{ gradeKey, subjectKey }} />
            )}
          </>
        )
      }
      back={
        school
          ? { href: getTownSquarePath({ ...place, insideId: null }), label: say(subject.name) }
          : { href: getTownPath({ source }), label }
      }
      readout={<TownReadout change={change} share={share} />}
      subtitle={school ? `${say(subject.name)} · ${say(grade.name)}` : say(grade.name)}
      title={school ? school.name : say(subject.name)}
    >
      <TownSquareView
        square={square}
        toPath={Object.fromEntries(
          schools.map(({ id }) => [id, getTownSquarePath({ ...place, insideId: id })]),
        )}
      />
    </PlaceChildPage>
  );
}

export default async function TownSquarePage({ searchParams }: Props) {
  return (
    <ListPage back={{ href: "/results", label: await getBackLabel() }}>
      <TownSquare searchParams={searchParams} />
    </ListPage>
  );
}
