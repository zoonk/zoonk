import "server-only";
import { tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { FIRST_VERSION, type GivenQuestion } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { toJson } from "../work/to-json";
import { toExamSkillId } from "./exam-questions";
import {
  DISCOUNTS,
  FRACTIONS,
  type SeedQuestion,
  UNWRITTEN,
  WHOLE_NUMBERS,
  writePathLibrary,
} from "./path-library";
import { answerPractice } from "./seed-class-work";
import {
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const PRACTICED_DAYS_AGO = 8;
/** What the discounts are built on came before the exam, so the discounts are what was asked about last. */
const FRACTIONS_DAYS_AGO = 12;
const GIVEN_DAYS_AGO = 5;
/** The class's own practice asks this many on each skill, and a path the ones after them. */
const ASKED_IN_CLASS = 4;

/** Who missed what in the class's practice, by their place in the class. Everybody else got it right. */
const MISSED: Record<string, readonly number[]> = {
  [DISCOUNTS]: [0, 2, 3, 4, 6, 7, 9, 10],
  [FRACTIONS]: [0, 3, 4, 6, 7, 10],
  [UNWRITTEN]: [8, 11],
  [WHOLE_NUMBERS]: [1, 5],
};

/** Who was given a path to the discounts, how far along it they are, and how its last practice went. */
const PATHS = [
  { done: 1, startsBefore: true, student: 0 },
  { done: 2, startsBefore: false, student: 2 },
  { done: 1, startsBefore: true, student: 6 },
  { done: 2, startsBefore: true, student: 7 },
  { done: 2, startsBefore: false, student: 9 },
  { done: 3, missesEnd: true, startsBefore: true, student: 10 },
] as const;

const daysAgo = (days: number) => new Date(Date.now() - days * MS_PER_DAY);

/** A copy for one piece of work, as giving makes it. */
function toGiven(assignmentId: string, questions: readonly SeedQuestion[]): GivenQuestion[] {
  return questions.map(
    ({ content, itemId, question, skillId }) =>
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Written beside this, in the shape of the format it names.
      ({
        citation: null,
        content,
        format: "multipleChoice",
        id: seededId(assignmentId, question),
        itemId,
        language: "pt",
        picture: null,
        points: 1,
        set: null,
        skillId,
      }) as GivenQuestion,
  );
}

function toContent(assignmentId: string, questions: readonly SeedQuestion[]) {
  const given = toGiven(assignmentId, questions);
  const letter = FIRST_VERSION;
  const versions = { [letter]: makeVersion({ assignmentId, letter, questions: given }) };
  return toJson({ questions: given, versions });
}

type Giving = {
  className: string;
  db: SchoolsDb;
  school: SeededSchool;
  students: readonly SeededName[];
  teacherId: string;
} & Pick<Awaited<ReturnType<typeof writePathLibrary>>, "lessons" | "names" | "questions">;

/** What the class practiced on each skill, which says who needs a hand with it. */
async function givePractices({
  className,
  db,
  names,
  questions,
  school: { key },
  students,
  teacherId,
}: Giving): Promise<void> {
  const classId = seededClassId(key, className);

  for (const [code, missed] of Object.entries(MISSED)) {
    const id = seededId(key, "paths practice", className, code);
    const answeredAt = daysAgo(code === FRACTIONS ? FRACTIONS_DAYS_AGO : PRACTICED_DAYS_AGO);
    const asked = questions.filter((one) => one.code === code).slice(0, ASKED_IN_CLASS);

    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId: seededSubjectId(key, { name: className, subject: "math" }),
        content: toContent(id, asked),
        createdAt: answeredAt,
        givenById: teacherId,
        id,
        kind: "practice",
        title: names.get(code) ?? "",
      })
      .onConflictDoNothing();

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await answerPractice({
      answeredAt,
      assignmentId: id,
      classId,
      db,
      isRight: ({ student }) => !missed.includes(student),
      key,
      students,
      teacherId,
    });
  }
}

type Stop = { code: string; kind: "lesson" | "practice" };

function listStops(startsBefore: boolean): Stop[] {
  return [
    ...(startsBefore ? [{ code: FRACTIONS, kind: "practice" as const }] : []),
    { code: DISCOUNTS, kind: "lesson" },
    { code: DISCOUNTS, kind: "practice" },
  ];
}

/** One student's path, with the first of its activities done on the days since. */
async function givePath(
  { className, db, lessons, names, questions, school: { key }, students, teacherId }: Giving,
  {
    done,
    missesEnd = false,
    startsBefore,
    student,
  }: (typeof PATHS)[number] & { missesEnd?: boolean },
): Promise<void> {
  const name = students[student];

  if (!name) {
    return;
  }

  const classId = seededClassId(key, className);
  const enrollmentId = seededEnrollmentId(key, name);
  const skillId = toExamSkillId(DISCOUNTS);

  const wrong = await db.query.workAnswers.findMany({
    columns: { id: true },
    where: {
      assignmentId: seededId(key, "paths practice", className, DISCOUNTS),
      personId: seededPersonId(key, name),
    },
  });

  for (const [position, { code, kind }] of listStops(startsBefore).entries()) {
    const id = seededId(enrollmentId, "path", String(position));
    const lessonId = lessons.find((lesson) => lesson.code === code)?.lessonId ?? null;
    const asked = questions.filter((one) => one.code === code).slice(ASKED_IN_CLASS);
    const isLesson = kind === "lesson";

    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId: seededSubjectId(key, { name: className, subject: "math" }),
        content: isLesson ? toJson({ questions: [] }) : toContent(id, asked),
        createdAt: daysAgo(GIVEN_DAYS_AGO),
        enrollmentIds: [enrollmentId],
        givenById: teacherId,
        id,
        kind,
        ...(isLesson && { lessonId, lessonVersion: 1 }),
        path: toJson({
          answerIds: wrong.map((answer) => answer.id),
          goalSkillId: skillId,
          id: seededId(enrollmentId, "path"),
          position,
        }),
        title: isLesson ? null : (names.get(code) ?? ""),
      })
      .onConflictDoNothing();

    const answeredAt = daysAgo(GIVEN_DAYS_AGO - 1 - position);

    if (position < done && isLesson) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await db
        .insert(tables.works)
        .values({
          assignmentId: id,
          classId,
          enrollmentId,
          finishedAt: answeredAt,
          id: seededId(id, "work"),
          personId: seededPersonId(key, name),
          state: "finished",
        })
        .onConflictDoNothing();
    }

    if (position < done && !isLesson) {
      const isEnd = code === DISCOUNTS;

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await answerPractice({
        answeredAt,
        assignmentId: id,
        classId,
        db,
        // The last one still missed, for somebody who did it all and needs another.
        isRight: ({ question }) => !(missesEnd && isEnd) || question === 0,
        key,
        students: [name],
        teacherId,
      });
    }
  }
}

/**
 * A class with paths in every place one can be: just begun, halfway, done, and done by somebody who still needs a hand.
 * The others need one and have none yet, one of them for something nobody wrote. Returns its lessons' pictures.
 */
export async function seedPaths({
  className,
  school,
  teacher,
}: {
  className: string;
  school: SeededSchool;
  teacher: SeededName;
}): Promise<{ lessonId: string; picture: string }[]> {
  const shelf = await writePathLibrary();
  const { students = [] } = school.classes.find(({ name }) => name === className) ?? {};

  await workInSchool(seededId(school.key, "school"), async ({ db }) => {
    const teacherId = seededPersonId(school.key, teacher);
    const giving = { ...shelf, className, db, school, students, teacherId };
    await givePractices(giving);

    for (const path of PATHS) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await givePath(giving, path);
    }
  });

  return shelf.lessons.map(({ lessonId, picture }) => ({ lessonId, picture }));
}
