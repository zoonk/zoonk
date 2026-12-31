"use client";

import {
  getClassPath,
  getClassWorkPath,
  getGivenPath,
  getNewcomerPath,
  getPlanPath,
  getTestPath,
} from "@/lib/school-paths";
import { type StuckToday } from "@zoonk/core/schools/day/get-stuck-today";
import { type Today } from "@zoonk/core/schools/day/list-today";
import { type PlanNews } from "@zoonk/core/schools/teaching/plan-news";
import { type AssignmentKind } from "@zoonk/db/enums";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted, useFormatter } from "next-intl";
import { type PictureKind, getKindPicture } from "../look/kind-stickers";
import { type WaitingThing } from "../look/waiting-cards";

/** One face, or a few overlapped, in a card's picture. */
const FACE_SIZE = "88cqw";
const FACES_SIZE = "58cqw";
const MOST_FACES = 2;

const WORK_PICTURES = {
  file: "file",
  lesson: "lesson",
  practice: "practice",
  quickCheck: "quickCheck",
  readAloud: "readAloud",
  test: "test",
  writing: "writing",
} as const satisfies Readonly<Record<AssignmentKind, PictureKind>>;

/** What came in, who's stuck, and what changed in what somebody planned or gave. */
export function useContentThings({
  crestOf,
  news,
  stuck,
  today: { fixedTests, newcomers, toCheck },
}: {
  crestOf: (one: { schoolId: string }) => Today["schools"][number] | null;
  news: readonly PlanNews[];
  stuck: readonly StuckToday[];
  today: Pick<Today, "fixedTests" | "newcomers" | "toCheck">;
}): WaitingThing[] {
  const t = useExtracted();
  const format = useFormatter();
  const locale = useAppLocale();

  /** Two by name, and how many more there are. */
  const nameFirst = (names: readonly string[]) => {
    const more = names.length - MOST_FACES;

    const others = t({
      description: "Ends a list of a few names, such as “Isaac, Kira and 2 others”.",
      message: "{count, plural, one {# other} other {# others}}",
      values: { count: more },
    });

    return format.list(more > 0 ? [...names.slice(0, MOST_FACES), others] : names);
  };

  const newsWords = {
    corrected: t({
      description: "Under a topic somebody planned: a mistake in its plan was put right.",
      message: "We fixed a mistake",
    }),
    sentBack: t({
      description: "Under a topic somebody planned: whoever reads plans asked for a change.",
      message: "Asked for a change",
    }),
    written: t({
      description: "Under a topic somebody planned: its plan is written now.",
      message: "Ready",
    }),
  } as const satisfies Record<PlanNews["kind"], string>;

  return [
    ...toCheck.map(({ assignmentId, classId, className, count, work }): WaitingThing => {
      const many = t({
        description: "How much of what students handed in waits for their teacher to read it.",
        message: "{count, number} to check",
        values: { count },
      });

      return {
        key: `${classId}:work`,
        line: work ? `${many}, ${className}` : className,
        open: { href: assignmentId ? getGivenPath(assignmentId) : getClassWorkPath(classId) },
        picture: work
          ? (work.picture ?? getKindPicture(WORK_PICTURES[work.kind]))
          : getKindPicture("theirWork"),
        title: work?.title || many,
      };
    }),
    ...stuck.map(({ classId, classSubjectId, schoolId, skill, students }): WaitingThing => ({
      art: (
        <FaceStack
          isNamed
          most={MOST_FACES}
          people={students
            .slice(0, MOST_FACES)
            .map(({ name, personId }) => ({ id: personId, name: name.full }))}
          size={FACES_SIZE}
        />
      ),
      crest: crestOf({ schoolId }),
      key: `${classSubjectId}:stuck`,
      line: skill,
      open: { href: getClassPath(classId) },
      title: t({
        description:
          "On a teacher's day: a few students who got the same thing wrong. {names} is a list such as “Isaac, Kira and Ben”.",
        message: "{count, plural, one {{names} is stuck} other {{names} are stuck}}",
        values: {
          count: students.length,
          names: nameFirst(students.map(({ name }) => name.short)),
        },
      }),
    })),
    ...news.map(({ id, kind, picture, title }): WaitingThing => ({
      key: id,
      line: newsWords[kind],
      open: { href: getPlanPath(id) },
      picture: picture ?? getKindPicture("plan"),
      title,
    })),
    ...fixedTests.map(({ assignmentId, className, isWaiting, title }): WaitingThing => ({
      key: `${assignmentId}:key`,
      line: isWaiting
        ? t({
            description:
              "Under a test of a closed term: the answer key of one question is wrong, and somebody has to decide. {name} is the class.",
            message: "Wrong answer key, {name}",
            values: { name: className },
          })
        : t({
            description:
              "Under a test: one question had a wrong answer key, and every student got its point. {name} is the class.",
            message: "We corrected a question, {name}",
            values: { name: className },
          }),
      open: { href: getTestPath(assignmentId) },
      picture: getKindPicture("test"),
      title,
    })),
    ...newcomers.map(({ className, enrollmentId, name, startsOn }): WaitingThing => ({
      art: <FaceStack isNamed people={[{ id: enrollmentId, name }]} size={FACE_SIZE} />,
      key: enrollmentId,
      line: formatIsoDate({ isoDate: startsOn, locale, today: startsOn }),
      open: { href: getNewcomerPath(enrollmentId) },
      title: t({
        description: "{name} is a new student and {className} the class.",
        message: "{name} joins {className}",
        values: { className, name },
      }),
    })),
  ];
}
