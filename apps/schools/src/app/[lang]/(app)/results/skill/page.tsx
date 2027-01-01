import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getKindPicture, getSubjectPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { ThingHead } from "@/components/look/thing-head";
import { listPaths } from "@/components/results/list-paths";
import { getSquarePath, readMeasure, readSquare } from "@/components/results/results-path";
import { StuckStudents } from "@/components/results/stuck-students";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  getResultSkills,
  getResults,
  getStuckStudents,
} from "@zoonk/core/schools/results/get-results";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/results/skill">;

const PICTURE_SIZE = 96;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "How the whole school is doing.", message: "Results" }) };
}

async function Students({ searchParams }: Pick<Props, "searchParams">) {
  const search = await searchParams;
  const asked = readSquare(search) ?? notFound();
  const skillId = isUuid(search.skill) ? search.skill : notFound();
  const { gradeKey, schoolId, subjectKey, termKey } = asked;

  const [t, locale, answer, seen, results] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getStuckStudents({ ...asked, skillId }),
    getResultSkills(asked),
    getResults({ measure: readMeasure(search), schoolId, termKey }),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next="/results" />;
  }

  const { students } = readyOrMissing(answer);
  const skill = readyOrMissing(seen).skills.find((one) => one.skillId === skillId) ?? notFound();
  const paths = await listPaths({ skillId, students, subjectKey });
  const { languages, measure, subjects } = readyOrMissing(results) ?? notFound();
  const subject = subjects.find(({ key }) => key === subjectKey) ?? notFound();

  return (
    <PlaceChildPage
      back={{
        href: getSquarePath({ gradeKey, measure, schoolId, subjectKey, termKey }),
        label: readName({ language: locale, languages, name: subject.name }),
      }}
      className="gap-9"
      header={
        <ThingHead
          art={
            <LessonPicture
              className="size-full"
              picture={skill.picture ?? getSubjectPicture({ languages, subjectKey })}
              size={PICTURE_SIZE}
            />
          }
          line={
            students.length > 0 &&
            t({
              description: "[heading] The skills some students of a class need help with.",
              message: "Need a hand",
            })
          }
          title={skill.name}
        />
      }
    >
      {students.length > 0 ? (
        <StuckStudents paths={paths} students={students} />
      ) : (
        <CoverShelf>
          <SchoolCover
            picture={getKindPicture("nothing")}
            title={t({
              description: "Of a skill no student of a grade needs help with.",
              message: "Nobody needs a hand with it",
            })}
          />
        </CoverShelf>
      )}
    </PlaceChildPage>
  );
}

export default async function SkillStudentsPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <ListPage
      back={{
        href: "/results",
        label: t({ description: "How the whole school is doing.", message: "Results" }),
      }}
    >
      <Students searchParams={searchParams} />
    </ListPage>
  );
}
