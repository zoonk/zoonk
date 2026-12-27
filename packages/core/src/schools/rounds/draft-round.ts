import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type TestRound, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readTestSkill } from "../../library/items/practice-bank";
import { type SchoolFields, defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { listSubjectKeys } from "../classes/subject-keys";
import { changeQuestions, refuseTooOld, testTitleSchema } from "../tests/draft-test";
import { toDraftContent } from "../tests/hold-test";
import { ownQuestionSchema } from "../tests/own-question";
import { askSchema, loadAsks, minutesSchema, toGivenQuestions } from "../tests/test-asks";
import { MOST_QUESTIONS } from "../tests/test-rules";
import { type GivenQuestion } from "../work/assignment-content";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { holdDraftRound, holdRoundTest, readRoundTests, saveRoundTest } from "./hold-round";
import { findGradeAge, readOfficeRules } from "./office";
import { type RoundRules } from "./round-rules";

/** Every grade of a subject at once, and more than a place has. */
const MOST_GRADES = 20;
/** More than a town has. */
const MOST_SCHOOLS = 2000;

/**
 * A question asked again is the same question: it keeps its id, which is how two rounds are compared. One whose
 * key was wrong comes back only when somebody has the right one.
 */
function askAgain(questions: readonly GivenQuestion[]): GivenQuestion[] {
  return questions
    .filter(({ hasNoKey }) => !hasNoKey)
    .map(({ everyoneGetsPoints: _given, ...question }) => question);
}

function findLastGiven(db: SchoolsDb): Promise<TestRound | undefined> {
  return db.query.testRounds.findFirst({
    orderBy: { givenAt: "desc" },
    where: { givenAt: { isNotNull: true } },
  });
}

/** The same questions as the round before, for each grade and subject it had. */
async function copyTests(db: SchoolsDb, { from, to }: { from: string; to: string }) {
  const tests = await readRoundTests(db, from);
  const again = tests.map((test) => ({ ...test, questions: askAgain(test.questions) }));

  if (again.length > 0) {
    await db
      .insert(tables.roundTests)
      .values(
        again.map(({ gradeKey, questions, rules: { minutes }, subjectKey }) => ({
          content: toDraftContent(questions),
          gradeKey,
          roundId: to,
          rules: toJson({ fixed: [], minutes } satisfies RoundRules),
          subjectKey,
        })),
      );
  }
}

/**
 * Starts a test for many classes, which nobody sees until it's given. It starts from the last one given, so what
 * both ask can be compared. An office makes one at a time: with one still being made, that's the one it opens.
 */
export const draftRound = defineSchoolChange({
  area: "rounds",
  input: z.strictObject({ schoolId: uuidSchema(), title: testTitleSchema }),
  name: "draftRound",
  output: z.object({ roundId: uuidSchema() }),
  run: async ({ db, school }, { title }) => {
    // Held, so a second tap finds what the first one made.
    await db.execute(sql`SELECT id FROM schools WHERE id = ${school.id}::uuid FOR NO KEY UPDATE`);

    const open = await db.query.testRounds.findFirst({ where: { givenAt: { isNull: true } } });

    if (open) {
      return { after: { title: open.title }, before: null, output: { roundId: open.id } };
    }

    const last = await findLastGiven(db);
    const id = randomUUIDv7();

    await db
      .insert(tables.testRounds)
      .values({ beforeId: last?.id, forSchoolIds: last?.forSchoolIds, id, title });

    if (last) {
      await copyTests(db, { from: last.id, to: id });
    }

    return { after: { title }, before: null, output: { roundId: id } };
  },
  target: ({ schoolId }) => ({ officeOf: schoolId }),
});

const changeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("title"), title: testTitleSchema }),
  z
    .strictObject({ firstDay: z.iso.date(), kind: z.literal("days"), lastDay: z.iso.date() })
    .refine(({ firstDay, lastDay }) => firstDay <= lastDay, "It ends after it starts"),
  /** Empty is all of them, and whichever joins later. */
  z.strictObject({
    forSchoolIds: z.array(uuidSchema()).max(MOST_SCHOOLS),
    kind: z.literal("schools"),
  }),
  z.strictObject({ kind: z.literal("dropTest"), roundTestId: uuidSchema() }),
  /** Without what the round before asked. */
  z.strictObject({ kind: z.literal("startOver") }),
]);

type Change = z.output<typeof changeSchema>;
export type RoundChange = z.input<typeof changeSchema>;

function toColumns(change: Change): Partial<TestRound> {
  switch (change.kind) {
    case "title":
      return { title: change.title };
    case "days":
      return { firstDay: parseIsoDay(change.firstDay), lastDay: parseIsoDay(change.lastDay) };
    case "schools":
      return { forSchoolIds: change.forSchoolIds };
    case "startOver":
      return { beforeId: null };
    case "dropTest":
      return {};
    default:
      return change satisfies never;
  }
}

/** One thing about a round still being made. */
export const changeRound = defineSchoolChange({
  area: "rounds",
  input: z.strictObject({ change: changeSchema, roundId: uuidSchema() }),
  name: "changeRound",
  output: z.object({}),
  run: async ({ db }, { change, roundId }) => {
    const { firstDay, forSchoolIds, lastDay, title } = await holdDraftRound(db, roundId);

    if (change.kind === "dropTest" || change.kind === "startOver") {
      await db
        .delete(tables.roundTests)
        .where(
          matching.roundTests({
            roundId,
            ...(change.kind === "dropTest" && { id: change.roundTestId }),
          }),
        );
    }

    foundRow(
      await db
        .update(tables.testRounds)
        .set({ ...toColumns(change), updatedAt: new Date() })
        .where(eq(tables.testRounds.id, roundId))
        .returning({ id: tables.testRounds.id }),
    );

    const before = {
      days: [firstDay && toIsoDay(firstDay), lastDay && toIsoDay(lastDay)],
      schools: forSchoolIds.length,
      title,
    };

    return {
      after: {
        ...before,
        ...(change.kind === "title" && { title: change.title }),
        ...(change.kind === "days" && { days: [change.firstDay, change.lastDay] }),
        ...(change.kind === "schools" && { schools: change.forSchoolIds.length }),
        change: change.kind,
      },
      before,
      output: {},
    };
  },
  target: ({ roundId }) => ({ round: roundId }),
});

/** A test for each of these grades in one subject, from the bank, or as the round before asked it. */
export const addRoundTests = defineSchoolChange({
  area: "rounds",
  input: z.strictObject({
    grades: z
      .array(z.strictObject({ asks: z.array(askSchema).max(MOST_QUESTIONS), gradeKey: z.string() }))
      .min(1)
      .max(MOST_GRADES),
    roundId: uuidSchema(),
    subjectKey: z.string(),
  }),
  load: ({ grades }) => loadAsks({ asks: grades.flatMap(({ asks }) => asks) }),
  name: "addRoundTests",
  output: z.object({}),
  run: async ({ db, loaded, now, school }, { grades, roundId, subjectKey }) => {
    const { beforeId, title } = await holdDraftRound(db, roundId);
    const rules = await readOfficeRules({ db, now, school });
    const before = beforeId ? await readRoundTests(db, beforeId) : [];

    if (!rules) {
      return refuse("rules");
    }

    const rows = grades.map(({ asks, gradeKey }) => {
      if (!listSubjectKeys({ gradeKeys: [gradeKey], rules }).includes(subjectKey)) {
        return refuse("notFound");
      }

      const own = new Set(asks.flatMap((ask) => ("itemId" in ask ? [ask.itemId] : [])));

      refuseTooOld(
        loaded.copied.filter(({ question }) => question.itemId && own.has(question.itemId)),
        findGradeAge(rules, gradeKey),
      );

      const asked = before.find(
        (test) => test.gradeKey === gradeKey && test.subjectKey === subjectKey,
      );

      const questions = asked
        ? askAgain(asked.questions)
        : toGivenQuestions({ asks, byId: null, loaded });

      return { content: toDraftContent(questions), gradeKey, roundId, subjectKey };
    });

    // One that's there already keeps its questions.
    await db.insert(tables.roundTests).values(rows).onConflictDoNothing();

    return {
      after: { grades: grades.map(({ gradeKey }) => gradeKey), subjectKey, title },
      before: null,
      output: {},
    };
  },
  target: ({ roundId }) => ({ round: roundId }),
});

const testChangeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ itemId: uuidSchema(), kind: z.literal("add") }),
  z.strictObject({ itemId: uuidSchema(), kind: z.literal("swap"), questionId: uuidSchema() }),
  z.strictObject({ kind: z.literal("drop"), questionId: uuidSchema() }),
  z.strictObject({
    kind: z.literal("own"),
    question: ownQuestionSchema,
    skillId: uuidSchema().nullable(),
  }),
  z.strictObject({ kind: z.literal("minutes"), minutes: minutesSchema }),
]);

export type RoundTestChange = z.input<typeof testChangeSchema>;

/** One thing about what a grade is asked in a subject, while nobody has it. */
export const changeRoundTest = defineSchoolChange({
  area: "rounds",
  input: z.strictObject({ change: testChangeSchema, roundTestId: uuidSchema() }),
  load: async ({ change }) => ({
    copied:
      change.kind === "add" || change.kind === "swap"
        ? await copyBankQuestions([change.itemId])
        : [],
    skill: change.kind === "own" && change.skillId ? await readTestSkill(change.skillId) : null,
  }),
  name: "changeRoundTest",
  output: z.object({}),
  run: async ({ db, loaded: { copied, skill }, now, school }, { change, roundTestId }) => {
    const { round, test } = await holdRoundTest(db, roundTestId);

    if (round.givenAt) {
      return refuse("given");
    }

    const { gradeKey, questions, rules, subjectKey } = test;
    const about = { change: change.kind, gradeKey, subjectKey, title: round.title };

    if (change.kind === "minutes") {
      const { minutes } = change;

      await saveRoundTest(db, {
        id: roundTestId,
        rules: toJson({ ...rules, minutes } satisfies RoundRules),
      });

      const before: SchoolFields = { minutes: rules.minutes };
      return { after: { ...about, minutes }, before, output: {} };
    }

    const place = await readOfficeRules({ db, now, school });

    if (change.kind === "add" || change.kind === "swap") {
      if (copied.length === 0) {
        return refuse("noQuestions");
      }

      refuseTooOld(copied, place && findGradeAge(place, gradeKey));
    }

    const next = changeQuestions({
      byId: null,
      change,
      copied: await askedBefore({ beforeId: round.beforeId, copied, db }),
      language: place?.languages[0] ?? "en",
      questions,
      skill,
    });

    if (!next || new Set(next.map(({ id }) => id)).size !== next.length) {
      return refuse("nothingElse");
    }

    if (next.length > MOST_QUESTIONS) {
      return refuse("tooMany");
    }

    await saveRoundTest(db, { content: toDraftContent(next), id: roundTestId });

    return {
      after: { ...about, questions: next.length },
      before: { questions: questions.length },
      output: {},
    };
  },
  target: ({ roundTestId }) => ({ roundTest: roundTestId }),
});

/** One the round before asked too comes back as it was asked then, so the two can be compared. */
async function askedBefore({
  beforeId,
  copied,
  db,
}: {
  beforeId: string | null;
  copied: Awaited<ReturnType<typeof copyBankQuestions>>;
  db: SchoolsDb;
}): Promise<typeof copied> {
  const before = beforeId && copied.length > 0 ? await readRoundTests(db, beforeId) : [];
  const asked = before.flatMap(({ questions }) => askAgain(questions));

  return copied.map((one) => {
    const question = asked.find(({ itemId }) => itemId !== null && itemId === one.question.itemId);
    return question ? { ...one, question } : one;
  });
}

/** One its office doesn't want. Nobody was given it, so nothing of anyone's goes with it. */
export const dropRound = defineSchoolChange({
  area: "rounds",
  input: z.strictObject({ roundId: uuidSchema() }),
  name: "dropRound",
  output: z.object({}),
  run: async ({ db }, { roundId }) => {
    const { title } = await holdDraftRound(db, roundId);

    // One given and taken back may be where another started from.
    await db
      .update(tables.testRounds)
      .set({ beforeId: null })
      .where(eq(tables.testRounds.beforeId, roundId));

    foundRow(
      await db
        .delete(tables.testRounds)
        .where(eq(tables.testRounds.id, roundId))
        .returning({ id: tables.testRounds.id }),
    );

    return { after: { dropped: true }, before: { title }, output: {} };
  },
  target: ({ roundId }) => ({ round: roundId }),
});
