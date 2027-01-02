import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { countTestQuestions } from "../../library/items/practice-bank";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolTarget } from "../access/targets";
import {
  findQuestionWriting,
  hasEndedSince,
  readAskedAt,
  toQuestionsKind,
} from "../content/question-work";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { startWritingLessons } from "../due/start-due-work";
import { pickStage } from "../work/old-enough";

/** A path asks for what several students need at once. */
export const MOST_ASKED = 12;
/** As many of a skill as a test ever looks at. */
const MOST_QUESTIONS_OF_SKILL = 40;

const askedSchema = {
  /** How old whoever is asked them is. */
  age: z.int().min(0),
  /** Skills, or topics nobody has found a skill for yet. */
  ids: z.array(uuidSchema()).min(1).max(MOST_ASKED),
};

/** The class they're for, or the school, for whoever plans for all of it. */
const forTeachingSchema = z.strictObject({
  ...askedSchema,
  about: z.union([
    z.strictObject({ classSubjectId: uuidSchema() }),
    z.strictObject({ schoolId: uuidSchema() }),
  ]),
});

/** What a grade is asked in a test an office makes for many classes. */
const forRoundSchema = z.strictObject({
  ...askedSchema,
  about: z.strictObject({ roundTestId: uuidSchema() }),
});

type ForTeaching = z.output<typeof forTeachingSchema>;
type ForRound = z.output<typeof forRoundSchema>;
export type AskedFor = ForRound["about"] | ForTeaching["about"];

function toTarget({ about }: { about: AskedFor }): SchoolTarget {
  if ("roundTestId" in about) {
    return { roundTest: about.roundTestId };
  }

  return "classSubjectId" in about
    ? { classSubject: about.classSubjectId }
    : { school: about.schoolId };
}

async function loadAsked({ age, ids }: { age: number; ids: readonly string[] }) {
  const stage = pickStage(age);

  if (stage === undefined) {
    return null;
  }

  const each = await findQuestionWriting({ ids, stage });

  const counted = await countTestQuestions(
    each.flatMap((found) => found?.asked.skillId ?? []).toSorted(),
  );

  const countOf = (skillId: string | null) =>
    counted
      .filter((kind) => kind.skillId === skillId && kind.stage === stage)
      .reduce((sum, { count }) => sum + count, 0);

  return {
    each: each.map(
      (found) =>
        found && { ...found, hasEnough: countOf(found.asked.skillId) >= MOST_QUESTIONS_OF_SKILL },
    ),
    stage,
  };
}

async function oweQuestions({
  db,
  loaded,
  now,
}: {
  db: SchoolsDb;
  loaded: Awaited<ReturnType<typeof loadAsked>>;
  now: Date;
}) {
  if (!loaded) {
    return refuse("tooYoung");
  }

  const { each, stage } = loaded;
  const found = each.filter((one) => one !== null);

  if (found.length < each.length) {
    return refuse("notThere");
  }

  const wanted = found.filter(({ hasEnough }) => !hasEnough);

  if (wanted.length === 0) {
    return refuse("enoughQuestions");
  }

  const kind = toQuestionsKind(stage);
  const askedAt = await readAskedAt(db, { kind, rowIds: wanted.map(({ id }) => id) });

  for (const { id, rows } of wanted) {
    const since = askedAt.get(id);

    // What's still on its way is what they're asking for. One that's over is asked for again from now.
    if (!since || hasEndedSince(rows, since)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await finishSchoolWork(db, { kind, rowId: id });
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await oweSchoolWork(db, { dueAt: now, kind, rowId: id });
    }
  }

  return { after: { skills: wanted.length }, before: null, output: {} };
}

/**
 * Three more questions on each of these, for everyone, written once however many teachers ask at the same moment.
 * It owes them, and the school's plan pays as it does for a lesson.
 */
export const askQuestions = defineSchoolChange({
  area: "teaching",
  input: forTeachingSchema,
  load: loadAsked,
  name: "askQuestions",
  needsLessons: true,
  output: z.object({}),
  run: oweQuestions,
  starts: () => startWritingLessons(),
  target: toTarget,
});

/** The same for an office, which teaches nobody and makes a test for many classes. */
export const askRoundQuestions = defineSchoolChange({
  area: "rounds",
  input: forRoundSchema,
  load: loadAsked,
  name: "askRoundQuestions",
  needsLessons: true,
  output: z.object({}),
  run: oweQuestions,
  starts: () => startWritingLessons(),
  target: toTarget,
});

const askedAtSchema = z.object({
  /** When each was asked for, by its id. Those that aren't on their way aren't here. */
  askedAt: z.record(z.string(), z.date()),
  mayAsk: z.boolean(),
  schoolId: z.string(),
});

async function showAskedAt({
  age,
  db,
  ids,
  mayChange,
  schoolId,
}: {
  age: number;
  db: SchoolsDb;
  ids: readonly string[];
  mayChange: boolean;
  schoolId: string;
}): Promise<z.output<typeof askedAtSchema>> {
  const stage = pickStage(age);

  const askedAt =
    stage === undefined ? [] : await readAskedAt(db, { kind: toQuestionsKind(stage), rowIds: ids });

  return {
    askedAt: Object.fromEntries(askedAt),
    mayAsk: stage !== undefined && mayChange,
    schoolId,
  };
}

/** What a school asked for that isn't there yet, and whether this person may ask. */
export const seeAskedQuestions = defineSchoolRead({
  area: "teaching",
  input: forTeachingSchema,
  name: "seeAskedQuestions",
  needsLessons: true,
  output: askedAtSchema,
  run: ({ db, may, school }, asked) =>
    showAskedAt({ ...asked, db, mayChange: may("change", "teaching"), schoolId: school.id }),
  target: toTarget,
});

/** The same for whoever makes a test for many classes. */
export const seeAskedForRound = defineSchoolRead({
  area: "rounds",
  input: forRoundSchema,
  name: "seeAskedForRound",
  needsLessons: true,
  output: askedAtSchema,
  run: ({ db, may, school }, asked) =>
    showAskedAt({ ...asked, db, mayChange: may("change", "rounds"), schoolId: school.id }),
  target: toTarget,
});
