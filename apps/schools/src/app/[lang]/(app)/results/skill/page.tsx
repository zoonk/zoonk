import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { ThingHead } from "@/components/look/thing-head";
import { findPractice } from "@/components/results/find-practice";
import { getSquarePath, readMeasure, readSquare } from "@/components/results/results-path";
import { StuckStudents } from "@/components/results/student-tiles";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  getResultSkills,
  getResults,
  getStuckStudents,
} from "@zoonk/core/schools/results/get-results";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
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
  const practice = await findPractice({ skillId, students, subjectKey });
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
            students.length > 0
              ? t("Got half or more wrong")
              : t({
                  description: "Of a skill every student of a grade answered well enough.",
                  message: "Nobody got half or more wrong",
                })
          }
          title={skill.name}
        />
      }
    >
      <StuckStudents
        action={(className) => {
          const href = practice.get(className);

          return (
            href && (
              <EnterLink className="self-start" href={href} size="lg">
                {t({
                  description:
                    "[button] Opens the practice there is on one skill, for the students of a class who need it.",
                  message: "Find them practice",
                })}
              </EnterLink>
            )
          );
        }}
        students={students}
      />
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
