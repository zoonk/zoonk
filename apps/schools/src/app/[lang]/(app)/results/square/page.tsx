import { SignInGate } from "@/components/app/sign-in-gate";
import {
  getResultsPath,
  getStuckPath,
  readMeasure,
  readSquare,
} from "@/components/results/results-path";
import { SquareReadout } from "@/components/results/square-readout";
import { SquareView } from "@/components/results/square-view";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getResultSkills, getResults } from "@zoonk/core/schools/results/get-results";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/results/square">;

async function getBackLabel() {
  const t = await getExtracted();
  return t({ description: "How the whole school is doing.", message: "Results" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getBackLabel() };
}

async function Square({ searchParams }: Pick<Props, "searchParams">) {
  const search = await searchParams;
  const asked = readSquare(search) ?? notFound();
  const { gradeKey, schoolId, subjectKey, termKey } = asked;

  const [answer, seen, label, locale] = await Promise.all([
    getResults({ measure: readMeasure(search), schoolId, termKey }),
    getResultSkills(asked),
    getBackLabel(),
    getAppLocale(),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next="/results" />;
  }

  const results = readyOrMissing(answer) ?? notFound();
  const skills = readyOrMissing(seen);
  const { languages, measure } = results;

  const isHere = (one: { gradeKey: string; subjectKey: string }) =>
    one.gradeKey === gradeKey && one.subjectKey === subjectKey;

  const cell = results.cells.find((one) => isHere(one)) ?? notFound();
  const grade = results.grades.find(({ key }) => key === gradeKey) ?? notFound();
  const subject = results.subjects.find(({ key }) => key === subjectKey) ?? notFound();
  const say = (name: typeof grade.name) => readName({ language: locale, languages, name });

  return (
    <PlaceChildPage
      back={{ href: getResultsPath({ measure, termKey: results.termKey }), label }}
      readout={<SquareReadout cell={cell} />}
      subtitle={say(grade.name)}
      title={say(subject.name)}
    >
      <SquareView
        classes={results.classes.filter((one) => isHere(one))}
        skills={skills}
        toPath={Object.fromEntries(
          skills.skills.map(({ skillId }) => [
            skillId,
            getStuckPath({ ...asked, measure, skillId, termKey: results.termKey }),
          ]),
        )}
      />
    </PlaceChildPage>
  );
}

export default async function SquarePage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{ href: "/results", label: await getBackLabel() }}
          title={<PendingTitle />}
        >
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Square searchParams={searchParams} />
    </Suspense>
  );
}
