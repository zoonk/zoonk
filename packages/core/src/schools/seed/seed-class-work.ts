import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { toInstant } from "../day/school-time";
import { buildCalendar } from "../places/calendar";
import { yearRulesSchema } from "../places/year-schema";
import { answerQuestions } from "../work/answer-questions";
import {
  FIRST_VERSION,
  type GivenQuestion,
  readAssignmentContent,
} from "../work/assignment-content";
import { listDueDays } from "../work/due-days";
import { makeVersion } from "../work/make-version";
import { sealWords } from "../work/own-words";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import {
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const DAYS_AWAY = 2;
const ANSWER_MS = 9000;
/** In the middle of a school day, wherever the school is. */
const NOON_MS = 18 * MS_PER_HOUR;
/** One in so many gets the first question wrong, and most of the class misses the last one. */
const MISSES_FIRST = 5;
const GETS_LAST = 3;

const PLANTS = [
  "The one by the window got taller and very green. The one in the dark went yellow and fell over.",
  "Mine in the dark grew long but thin, and it was almost white. I think it was looking for light.",
  "They were the same the first week. Then the dark one stopped and its leaves came off.",
];

export type Given = { classId: string; db: SchoolsDb; key: string; teacherId: string };

/** The student who missed the last days, so there's something to catch up on. */
async function beAway({ classId, db, key, name }: Given & { name: SeededName }): Promise<Date[]> {
  const rolls = await db.query.attendanceRolls.findMany({
    limit: DAYS_AWAY,
    offset: 1,
    orderBy: { day: "desc" },
    where: { classId },
  });

  const enrollmentId = seededEnrollmentId(key, name);

  const known = await db.query.attendanceMarks.findFirst({
    where: { classId, meaning: "unexcused" },
  });

  if (rolls.length > 0) {
    await db
      .insert(tables.attendanceMarks)
      .values(
        rolls.map(({ id }) => ({
          classId,
          code: known?.code ?? "",
          enrollmentId,
          meaning: "unexcused" as const,
          rollId: id,
        })),
      )
      .onConflictDoNothing();
  }

  return rolls.map(({ day }) => new Date(day.getTime() + NOON_MS)).toReversed();
}

/** Some of them miss the first question, and most of them the last. */
function missesEnds({
  isLast,
  question,
  student,
}: {
  isLast: boolean;
  question: number;
  student: number;
}) {
  return isLast ? student % GETS_LAST === 0 : question > 0 || student % MISSES_FIRST !== 1;
}

/** What a student who knows it says, or one who doesn't. Null for a question no seed answers. */
function pickAnswer({
  knows,
  places,
  question,
}: {
  knows: boolean;
  /** Where its choices are on the sheet. */
  places: { choices: readonly number[] } | undefined;
  question: GivenQuestion;
}) {
  if (question.format === "trueFalse") {
    return { isTrue: question.content.isTrue === knows };
  }

  if (question.format === "numeric") {
    const { answer } = question.content.math;
    return { number: knows ? answer : answer + 1 };
  }

  if (question.format !== "multipleChoice") {
    return null;
  }

  const picked = question.content.options.findIndex(({ isCorrect }) => isCorrect === knows);
  return { selectedIndex: places?.choices.indexOf(picked) ?? 0 };
}

/** Answers a set of questions for these students. */
export async function answerPractice({
  answeredAt = new Date(),
  assignmentId,
  classId,
  db,
  isRight = missesEnds,
  key,
  students,
}: Given & {
  answeredAt?: Date;
  assignmentId: string;
  isRight?: typeof missesEnds;
  students: readonly SeededName[];
}) {
  const { content } = foundRow(
    await db.query.assignments.findFirst({ where: { id: assignmentId } }),
  );
  // A test's questions have the same shape.
  const { questions, versions } = readAssignmentContent({ content, kind: "practice" });
  const workId = (name: SeededName) => seededId(key, "work", assignmentId, ...name);

  const works = students.map((name) => ({
    id: workId(name),
    personId: seededPersonId(key, name),
    variant: FIRST_VERSION,
  }));

  if (students.length > 0) {
    await db
      .insert(tables.works)
      .values(
        students.map((name) => ({
          assignmentId,
          classId,
          enrollmentId: seededEnrollmentId(key, name),
          finishedAt: answeredAt,
          id: workId(name),
          personId: seededPersonId(key, name),
          state: "finished" as const,
          variant: FIRST_VERSION,
        })),
      )
      .onConflictDoNothing();
  }

  await answerQuestions({
    answers: works.flatMap((work, student) =>
      questions.flatMap((question, index) => {
        const isLast = index === questions.length - 1;
        const knows = isRight({ isLast, question: index, student });
        const answer = pickAnswer({ knows, places: versions[FIRST_VERSION]?.[index], question });

        if (!answer) {
          return [];
        }

        return [
          {
            answer,
            answeredAt,
            durationMs: ANSWER_MS,
            questionId: question.id,
            submissionId: seededId(work.id, question.id),
            via: "screen" as const,
            work,
          },
        ];
      }),
    ),
    assignmentId,
    db,
  });
}

/**
 * What a class has to do besides its lesson: practice most of them finished and many missed the same way,
 * something to hand in that a few have, a text for any day, and a student who was away when it was given.
 */
export async function seedClassWork({
  away,
  className,
  itemIds,
  school: { classes, key },
  skillName,
  teacher,
}: {
  away: SeededName;
  className: string;
  itemIds: readonly string[];
  school: SeededSchool;
  skillName: string;
  teacher: SeededName;
}): Promise<void> {
  const copied = await copyBankQuestions(itemIds);
  const questions = copied.map(({ question }) => question);
  const classId = seededClassId(key, className);
  const { grade = "", students = [] } = classes.find(({ name }) => name === className) ?? {};
  const here = students.filter((name) => name.join(" ") !== away.join(" "));
  const id = (work: string) => seededId(key, "assignment", className, work);
  const subject = (name: string) => seededSubjectId(key, { name: className, subject: name });

  await workInSchool(seededId(key, "school"), async ({ db, school }) => {
    const given = { classId, db, key, teacherId: seededPersonId(key, teacher) };
    const [first = new Date(), second = first] = await beAway({ ...given, name: away });
    const today = getSchoolDay({ now: new Date(), timeZone: school.timeZone });

    const { year } = foundRow(
      await db.query.schoolClasses.findFirst({ where: { id: classId }, with: { year: true } }),
    );

    const [soon, later = soon] = listDueDays({
      calendar: buildCalendar({ grade, rules: yearRulesSchema.parse(year.rules) }),
      today: toIsoDay(today),
    }).map((day) => toInstant({ day, time: "23:59", timeZone: school.timeZone }));

    const shared = { classId, givenById: given.teacherId };

    await db
      .insert(tables.assignments)
      .values([
        {
          ...shared,
          classSubjectId: subject("science"),
          content: toJson({
            accepts: ["photo", "voice", "text"],
            prompt:
              "Put one plant by a window and one in a dark cupboard. After a week, tell what happened to each one, with a photo or in your own words.",
          }),
          createdAt: first,
          dueAt: later,
          id: id("plants"),
          kind: "file",
          title: "A plant in the dark",
        },
        {
          ...shared,
          classSubjectId: subject("math"),
          content: toJson({
            questions,
            versions: {
              [FIRST_VERSION]: makeVersion({
                assignmentId: id("practice"),
                letter: FIRST_VERSION,
                questions,
              }),
            },
          }),
          createdAt: second,
          dueAt: soon,
          id: id("practice"),
          kind: "practice",
          title: skillName,
        },
        {
          ...shared,
          classSubjectId: subject("english"),
          content: toJson({
            language: "en",
            prompt: "What would a visitor notice first on your street? Write about 100 words.",
            rubric: [],
          }),
          id: id("street"),
          kind: "writing",
          title: "Your street",
        },
      ])
      .onConflictDoNothing();

    await db
      .insert(tables.works)
      .values(
        PLANTS.flatMap((text, index) => {
          const name = here[index + 1];

          return name
            ? [
                {
                  assignmentId: id("plants"),
                  classId,
                  enrollmentId: seededEnrollmentId(key, name),
                  finishedAt: new Date(),
                  id: seededId(key, "work", "plants", ...name),
                  personId: seededPersonId(key, name),
                  state: "handedIn" as const,
                  words: sealWords([text]),
                },
              ]
            : [];
        }),
      )
      .onConflictDoNothing();

    // The first of the class still has it to do, so her page has something on it.
    await answerPractice({
      ...given,
      assignmentId: id("practice"),
      students: here.slice(1, -DAYS_AWAY),
    });
  });
}

/** One piece of practice a class did a while ago, which is enough for its school's results to say something. */
export async function seedPractice({
  className,
  daysAgo,
  doneBy = 1,
  itemIds,
  school: { classes, key },
  skillName,
  subject,
  teacher,
}: {
  className: string;
  daysAgo: number;
  /** How much of the class, from 0 to 1. */
  doneBy?: number;
  itemIds: readonly string[];
  school: SeededSchool;
  skillName: string;
  subject: string;
  teacher: SeededName;
}): Promise<void> {
  const copied = await copyBankQuestions(itemIds);
  const questions = copied.map(({ question }) => question);
  const assignmentId = seededId(key, "practice", className, subject);
  const classId = seededClassId(key, className);
  const answeredAt = new Date(Date.now() - daysAgo * MS_PER_DAY);
  const teacherId = seededPersonId(key, teacher);
  const letter = FIRST_VERSION;
  const students = classes.find(({ name }) => name === className)?.students ?? [];

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId: seededSubjectId(key, { name: className, subject }),
        content: toJson({
          questions,
          versions: { [letter]: makeVersion({ assignmentId, letter, questions }) },
        }),
        createdAt: answeredAt,
        givenById: teacherId,
        id: assignmentId,
        kind: "practice",
        title: skillName,
      })
      .onConflictDoNothing();

    await answerPractice({
      answeredAt,
      assignmentId,
      classId,
      db,
      key,
      students: students.slice(0, Math.ceil(students.length * doneBy)),
      teacherId,
    });
  });
}
