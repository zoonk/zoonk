import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ComparedReadout } from "@/components/results/compared-readout";
import {
  getResultsPath,
  getStuckPath,
  readMeasure,
  readSquare,
} from "@/components/results/results-path";
import { getResultsTitle } from "@/components/results/results-title";
import { SquareView } from "@/components/results/square-view";
import { getClassReportPath } from "@/lib/class-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getResultSkills, getResults } from "@zoonk/core/schools/results/get-results";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/results/square">;

export { getResultsMetadata as generateMetadata } from "@/components/results/results-title";

async function Square({ searchParams }: Pick<Props, "searchParams">) {
  const search = await searchParams;
  const asked = readSquare(search) ?? notFound();
  const { gradeKey, schoolId, subjectKey, termKey } = asked;

  const [t, answer, seen, label, locale, areas] = await Promise.all([
    getExtracted(),
    getResults({ measure: readMeasure(search), schoolId, termKey }),
    getResultSkills(asked),
    getResultsTitle(),
    getAppLocale(),
    getMyAreas({ schoolId }),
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
  const terms = results.terms.map(({ key, name }) => ({ key, name: say(name) }));
  const at = terms.findIndex(({ key }) => key === results.termKey);
  const scale = results.scales[gradeKey] ?? null;

  return (
    <PlaceChildPage
      back={{ href: getResultsPath({ measure, termKey: results.termKey }), label }}
      readout={<ComparedReadout before={terms[at - 1]?.name ?? ""} cell={cell} scale={scale} />}
      subtitle={
        <FactSegments
          facts={[
            say(grade.name),
            terms[at]?.name,
            cell.students
              ? t("{count, plural, one {# student} other {# students}}", { count: cell.students })
              : null,
          ]}
        />
      }
      title={say(subject.name)}
    >
      <SquareView
        classes={results.classes
          .filter((one) => isHere(one))
          .map((one) => ({
            ...one,
            href: areas.work && getClassReportPath(one.id, { termKey: results.termKey }),
          }))}
        languages={languages}
        marks={measure === "marks" ? skills.marks : null}
        scale={scale}
        skills={skills}
        subjectKey={subjectKey}
        terms={terms}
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
    <ListPage back={{ href: "/results", label: await getResultsTitle() }}>
      <Square searchParams={searchParams} />
    </ListPage>
  );
}
