import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { itemImageSchema } from "../../library/items/item-image";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { shaped } from "../access/shaped";
import { listSubjectKeys } from "../classes/subject-keys";
import { localizedSchema } from "../places/place-schema";
import { type YearRules } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { showAsked } from "../tests/show-asked";
import { toSchoolDay } from "../work/given-rows";
import { isHeardAt } from "../work/old-enough";
import { isRoundOver } from "./give-round";
import { readRoundTest, readRoundTests } from "./hold-round";
import { findGradeAge, findGradeCurriculum, readOfficeRules } from "./office";
import { type ReadRoundTest, keptKeySchema } from "./round-rules";

const namedSchema = z.object({ key: z.string(), name: localizedSchema });

const gradeSubjectSchema = z.object({
  /** The official list it follows, whose items say what to ask. */
  curriculum: z.string().nullable(),
  key: z.string(),
});

const daysSchema = {
  firstDay: z.iso.date().nullable(),
  /** It can ask our questions too. Without our lessons an office writes its own. */
  hasLessons: z.boolean(),
  isGiven: z.boolean(),
  /** Its last day went by. */
  isOver: z.boolean(),
  lastDay: z.iso.date().nullable(),
  mayChange: z.boolean(),
  title: z.string(),
  today: z.iso.date(),
};

const roundSchema = z.object({
  ...daysSchema,
  /** Empty for all of a town's. */
  forSchoolIds: z.array(z.string()),
  /** Every grade it could ask, with its subjects. */
  grades: z.array(
    namedSchema.extend({
      /** Null where its place doesn't say, and then no question is sure to suit it. */
      age: z.int().nullable(),
      subjects: z.array(gradeSubjectSchema),
    }),
  ),
  id: z.string(),
  /** It asks again some of what the round before did. */
  isFromBefore: z.boolean(),
  isTown: z.boolean(),
  languages: z.array(z.string()),
  schoolId: z.string(),
  subjects: z.array(namedSchema),
  tests: z.array(
    z.object({
      gradeKey: z.string(),
      id: z.string(),
      /** Keys it looked at after a teacher said they're wrong. */
      kept: z.array(keptKeySchema),
      questions: z.int(),
      subjectKey: z.string(),
    }),
  ),
});

export type SeenRound = z.output<typeof roundSchema>;

/** Grades from the first, and a grade's subjects as its place lists them. */
function sortTests<Test extends { gradeKey: string; subjectKey: string }>(
  tests: readonly Test[],
  rules: YearRules,
): Test[] {
  const all = rules.stages.flatMap(({ grades }) => grades);
  const grades = all.map(({ key }) => key);
  const subjects = rules.subjects.map(({ key }) => key);

  return tests.toSorted(
    (a, b) =>
      subjects.indexOf(a.subjectKey) - subjects.indexOf(b.subjectKey) ||
      grades.indexOf(a.gradeKey) - grades.indexOf(b.gradeKey),
  );
}

/** A test many classes take, from its draft to its last day, as the office that makes it sees it. */
export const seeRound = defineSchoolRead({
  area: "rounds",
  input: z.strictObject({ roundId: uuidSchema() }),
  name: "seeRound",
  output: roundSchema.nullable(),
  run: async ({ db, may, now, school }, { roundId }) => {
    const round = await db.query.testRounds.findFirst({ where: { id: roundId } });
    const rules = await readOfficeRules({ db, now, school });

    if (!round || !rules) {
      return null;
    }

    const { beforeId, firstDay, forSchoolIds, givenAt, lastDay, title } = round;
    const { timeZone } = school;
    const tests = await readRoundTests(db, roundId);

    return {
      firstDay: firstDay && toIsoDay(firstDay),
      forSchoolIds,
      grades: rules.stages
        .flatMap(({ grades }) => grades)
        .map(({ key, name }) => ({
          age: findGradeAge(rules, key),
          key,
          name,
          subjects: listSubjectKeys({ gradeKeys: [key], rules }).map((subjectKey) => ({
            curriculum: findGradeCurriculum({ gradeKey: key, rules, subjectKey }),
            key: subjectKey,
          })),
        })),
      hasLessons: hasLessons(school.plan),
      id: roundId,
      isFromBefore: beforeId !== null,
      isGiven: givenAt !== null,
      isOver: isRoundOver({ lastDay, now, timeZone }),
      isTown: school.kind === "network",
      languages: rules.languages,
      lastDay: lastDay && toIsoDay(lastDay),
      mayChange: may("change", "rounds"),
      schoolId: school.id,
      subjects: rules.subjects.map(({ key, name }) => ({ key, name })),
      tests: sortTests(tests, rules).map(
        ({ gradeKey, id, questions, rules: { kept }, subjectKey }) => ({
          gradeKey,
          id,
          kept,
          questions: questions.length,
          subjectKey,
        }),
      ),
      title,
      today: toSchoolDay(now, timeZone),
    };
  },
  target: ({ roundId }) => ({ round: roundId }),
});

const questionSchema = z.object({
  choices: z.array(
    z.object({
      isRight: z.boolean(),
      /** What a child who doesn't read yet touches. Null for an answer somebody reads. */
      picture: itemImageSchema.nullable(),
      text: z.string().nullable(),
    }),
  ),
  /** When its key was found wrong and everyone got its points. */
  fixedAt: z.iso.datetime().nullable(),
  id: z.string(),
  /** The round before asked it too, so what each got can be compared. */
  isAgain: z.boolean(),
  /** A voice asks it, and its answers are pictures. */
  isHeard: z.boolean(),
  itemId: z.string().nullable(),
  language: z.string(),
  skillId: z.string().nullable(),
  support: shaped("QuestionSupport"),
  text: z.string(),
});

const roundTestSchema = z.object({
  ...daysSchema,
  /** How old the grade is, whom each question must suit. */
  age: z.int().nullable(),
  /** The official list the grade follows in this subject. */
  curriculum: z.string().nullable(),
  gradeKey: z.string(),
  gradeName: localizedSchema,
  id: z.string(),
  /** Whoever takes it doesn't read yet, so it's asked by a voice on a screen. */
  isHeard: z.boolean(),
  languages: z.array(z.string()),
  minutes: z.int().nullable(),
  questions: z.array(questionSchema),
  roundId: z.string(),
  schoolId: z.string(),
  /** By skill, for its questions. */
  skillNames: z.record(z.string(), z.string()),
  subjectKey: z.string(),
  subjectName: localizedSchema,
});

export type SeenRoundTest = z.output<typeof roundTestSchema>;

async function listAskedBefore(
  db: SchoolsDb,
  { beforeId, test }: { beforeId: string | null; test: ReadRoundTest },
): Promise<Set<string>> {
  const before = beforeId ? await readRoundTests(db, beforeId) : [];

  return new Set(
    before
      .filter(
        ({ gradeKey, subjectKey }) => gradeKey === test.gradeKey && subjectKey === test.subjectKey,
      )
      .flatMap(({ questions }) => questions.map(({ id }) => id)),
  );
}

/** What one grade is asked in one subject, with its answers, for the office that makes it. */
export const seeRoundTest = defineSchoolRead({
  area: "rounds",
  complete: async (test) => {
    if (!test) {
      return null;
    }

    const names = await getSkillNameRows(toIdKey(test.questions.map(({ skillId }) => skillId)));
    return { ...test, skillNames: Object.fromEntries(names.map(({ id, name }) => [id, name])) };
  },
  input: z.strictObject({ roundTestId: uuidSchema() }),
  name: "seeRoundTest",
  output: roundTestSchema.nullable(),
  run: async ({ db, may, now, school }, { roundTestId }) => {
    const { round, test } = await readRoundTest(db, roundTestId);
    const rules = await readOfficeRules({ db, now, school });

    if (!rules) {
      return null;
    }

    const { firstDay, givenAt, lastDay, title } = round;
    const { gradeKey, questions, subjectKey } = test;
    const { timeZone } = school;
    const again = await listAskedBefore(db, { beforeId: round.beforeId, test });
    const grades = rules.stages.flatMap((stage) => stage.grades);

    return {
      age: findGradeAge(rules, gradeKey),
      curriculum: findGradeCurriculum({ gradeKey, rules, subjectKey }),
      firstDay: firstDay && toIsoDay(firstDay),
      gradeKey,
      gradeName: grades.find(({ key }) => key === gradeKey)?.name ?? { en: gradeKey },
      hasLessons: hasLessons(school.plan),
      id: roundTestId,
      isGiven: givenAt !== null,
      isHeard: isHeardAt(findGradeAge(rules, gradeKey)),
      isOver: isRoundOver({ lastDay, now, timeZone }),
      languages: rules.languages,
      lastDay: lastDay && toIsoDay(lastDay),
      mayChange: may("change", "rounds"),
      minutes: test.rules.minutes,
      questions: questions.map((question) => ({
        fixedAt: test.rules.fixed.find(({ questionId }) => questionId === question.id)?.at ?? null,
        id: question.id,
        isAgain: again.has(question.id),
        itemId: question.itemId,
        language: question.language,
        skillId: question.skillId,
        ...showAsked(question),
      })),
      roundId: round.id,
      schoolId: school.id,
      skillNames: {},
      subjectKey,
      subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      title,
      today: toSchoolDay(now, timeZone),
    };
  },
  target: ({ roundTestId }) => ({ roundTest: roundTestId }),
});
