import "server-only";
import { type WorkAnswer } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { listExpectedStudents } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { findPlace } from "../places/find-place";
import { fitsCard } from "../room/room-set";
import { listAskedItems } from "../work/class-place";
import { toSchoolDay } from "../work/given-rows";
import { readClassToGive } from "../work/given-to";
import { showQuestion } from "../work/show-question";
import { TRUE_FALSE, countChoices } from "../work/question-choices";
import { readSavedAnswer } from "../work/saved-answer";
import { readTest } from "./hold-test";
import { toTallied } from "./tallied-answer";
import {
  type TalliedAnswer,
  findMostMissed,
  scoreStudent,
  tallyQuestion,
  tallySkills,
  weighFirst,
} from "./tally-test";
import { isLeftOver, readClock } from "./test-clock";
import { TEST_WAYS } from "./test-rules";

const AWAY = ["excused", "unexcused"] as const;

const choiceTallySchema = z.object({
  count: z.int(),
  isRight: z.boolean(),
  /** Null for true and false, whose words are the app's. */
  text: z.string().nullable(),
});

type ShownQuestion = ReturnType<typeof showQuestion>;

const questionSchema = z.object({
  /** Empty for one answered in writing. */
  choices: z.array(choiceTallySchema),
  /** A card can answer it. */
  fitsCard: z.boolean(),
  /** When its key was found wrong and everyone got its points. */
  fixedAt: z.iso.datetime().nullable(),
  id: z.string(),
  itemId: z.string().nullable(),
  language: z.string(),
  /** How many answered. */
  of: z.int(),
  right: z.int(),
  skillId: z.string().nullable(),
  /** What it's asked with, such as the text above it. */
  support: z.custom<Pick<ShownQuestion, "context" | "image" | "visual">>(),
  text: z.string(),
});

const testSchema = z.object({
  askedItemIds: z.array(z.string()),
  classId: z.string(),
  className: z.string(),
  classSubjectId: z.string(),
  /** Null for any day. */
  day: z.iso.date().nullable(),
  isFirst: z.boolean(),
  isGiven: z.boolean(),
  languages: z.array(z.string()),
  mayChange: z.boolean(),
  minutes: z.int().nullable(),
  missedId: z.string().nullable(),
  offersCards: z.boolean(),
  questions: z.array(questionSchema),
  schoolId: z.string(),
  skills: z.array(
    z.object({
      of: z.int(),
      right: z.int(),
      skillId: z.string(),
      /** By student, for the year's first test. */
      students: z.array(
        z.object({ level: z.enum(["empty", "full", "half"]), personId: z.string() }),
      ),
    }),
  ),
  students: z.array(
    z.object({
      enrollmentId: z.string(),
      fit: z.object({ isLarge: z.boolean(), isShort: z.boolean() }).nullable(),
      name: shownNameSchema,
      personId: z.string(),
      /** Null before anything of theirs is here. */
      score: z.object({ got: z.number(), of: z.number(), waiting: z.int() }).nullable(),
      state: z.enum(["done", "notYet", "started"]),
      variant: z.string().nullable(),
      wasAway: z.boolean(),
      workId: z.string().nullable(),
    }),
  ),
  title: z.string(),
  today: z.iso.date(),
  tries: z.int(),
  versions: z.int(),
  way: z.enum(TEST_WAYS),
  /** The youngest of the class, whom each question must suit. */
  youngest: z.int().nullable(),
});

export type SeenTest = z.output<typeof testSchema>;

/** A test, from its first draft to what its class answered. */
export const seeTest = defineSchoolRead({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeTest",
  output: testSchema.nullable(),
  run: async ({ db, may, now, school, target }, { assignmentId }) => {
    const test = await readTest(db, assignmentId);
    const { classId, classSubjectId } = target;

    if (!test || !classId || !classSubjectId) {
      return null;
    }

    const { content, isGiven, row, rules } = test;
    const { year, ...schoolClass } = row.classSubject.schoolClass;
    const given = await readClassToGive({ classId, db, now, school });

    const day =
      year.state === "closed" ? year.endsOn : getSchoolDay({ now, timeZone: school.timeZone });

    const students = await listExpectedStudents({ classId, day, db, expected: null, school });

    const works = await db.work.findMany({
      include: { answers: { where: { round: 1 } } },
      orderBy: { try: "asc" },
      where: { assignmentId },
    });

    // The latest try is the one that counts, and one whose time ran out with nobody there is done.
    const latest = new Map(
      works.map((work) => [
        work.enrollmentId,
        isLeftOver({ closesAt: row.dueAt, now, work })
          ? { ...work, state: "finished" as const }
          : work,
      ]),
    );

    const givenOn = row.opensAt ?? row.createdAt;

    const away = await db.attendanceMark.findMany({
      select: { enrollmentId: true },
      where: {
        classId,
        meaning: { in: [...AWAY] },
        roll: { day: getSchoolDay({ now: givenOn, timeZone: school.timeZone }) },
      },
    });

    const { questions, versions } = content;

    const answers = students.flatMap(({ enrollmentId }) =>
      (latest.get(enrollmentId)?.answers ?? []).map((answer) => toTallied(enrollmentId, answer)),
    );

    const tallies = questions.map((question) => tallyQuestion(question, answers));
    const isAway = new Set(away.map(({ enrollmentId }) => enrollmentId));

    return {
      askedItemIds: isGiven ? [] : await listAskedItems({ classSubjectId, db }),
      classId,
      className: schoolClass.name,
      classSubjectId,
      day: row.opensAt && toSchoolDay(row.opensAt, school.timeZone),
      isFirst: rules.isFirst,
      isGiven,
      languages: given.rules.languages,
      mayChange: may("change", "work") && year.state === "open",
      minutes: rules.minutes,
      missedId: findMostMissed({ questions, tallies })?.questionId ?? null,
      offersCards:
        findPlace({ changes: school.settings.place, code: school.place }).answerCards !== false,
      questions: questions.map((question, index) => {
        const { choices = [], of = 0, right = 0 } = tallies[index] ?? {};

        const { context, image, question: text, visual } = showQuestion({
          choices: choices.map((_, place) => place),
          question,
        });

        return {
          choices,
          fitsCard: fitsCard(question),
          fixedAt: rules.fixed.find(({ questionId }) => questionId === question.id)?.at ?? null,
          id: question.id,
          itemId: question.itemId,
          language: question.language,
          of,
          right,
          skillId: question.skillId,
          support: { context, image, visual },
          text,
        };
      }),
      schoolId: school.id,
      skills: tallySkills({ questions, tallies }).map(({ skillId, ...skill }) => {
        const ids = new Set(questions.flatMap((one) => (one.skillId === skillId ? [one.id] : [])));

        return {
          ...skill,
          skillId,
          students: students.flatMap(({ enrollmentId, personId }) => {
            const own = answers.filter(
              (one) => one.enrollmentId === enrollmentId && ids.has(one.questionId),
            );

            return own.length > 0 ? [{ level: weighFirst(own), personId }] : [];
          }),
        };
      }),
      students: students.map(({ enrollmentId, name, personId }) => {
        const work = latest.get(enrollmentId);
        const sheet = rules.sheets.find((one) => one.enrollmentId === enrollmentId);
        const variant = work?.variant ?? sheet?.variant ?? null;

        return {
          enrollmentId,
          fit: rules.fit[enrollmentId] ?? null,
          name,
          personId,
          score:
            work && work.state !== "started"
              ? scoreStudent({
                  answers: answers.filter((one) => one.enrollmentId === enrollmentId),
                  asked: (versions[variant ?? "A"] ?? []).map(({ questionId }) => questionId),
                  questions,
                })
              : null,
          state: getState(work),
          variant,
          wasAway: !work && isAway.has(enrollmentId),
          workId: work?.id ?? null,
        };
      }),
      title: row.title ?? "",
      today: given.today,
      tries: rules.tries,
      versions: rules.versions,
      way: rules.way,
      youngest: getYoungest(given),
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

function getState(work: { state: string } | undefined): "done" | "notYet" | "started" {
  if (!work) {
    return "notYet";
  }

  return work.state === "started" ? "started" : "done";
}

function getYoungest({ ageOf, enrollments }: Awaited<ReturnType<typeof readClassToGive>>) {
  const ages = enrollments.map(({ gradeKey }) => ageOf(gradeKey));
  const known = ages.filter((age) => age !== null);
  return ages.length > 0 && known.length === ages.length ? Math.min(...known) : null;
}
