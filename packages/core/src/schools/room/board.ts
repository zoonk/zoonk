import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { readLessonStage } from "../../library/lessons/read-lesson-stage";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { shaped } from "../access/shaped";
import { type ClassGoal, classGoalSchema, readClassGoal } from "../goal/class-goal";
import { type SharedPlan } from "../library/library-contract";
import { getSharedPlan } from "../library/shared-items";
import { hasLessons } from "../plans/school-plan";
import { toJson } from "../work/to-json";
import { loadBoardLesson, readClassForLesson } from "./board-lesson";
import { boardStepSchema, readBoardStep } from "./board-step";
import { CARD_LETTERS, MOST_TEAMS } from "./room-answers";
import { type RoomQuestionView, listAsked, openRoomSet, showToRoom } from "./room-set";

/** A teacher who forgets it leaves nothing on the wall for the next class. */
const SHOWN_FOR_MS = MS_PER_HOUR;
const MOST_IN_A_ROOM = 200;
const MOST_QUESTIONS = 16;
const MOST_SCREENS = 200;
const MOST_SEALED = 200_000;

const countSchema = z.int().min(0).max(MOST_IN_A_ROOM);

const raceSchema = z.strictObject({
  /** How far each table is, from 0 to 1. */
  teams: z.array(z.number().min(0).max(1)).max(MOST_TEAMS),
});

const answerSchema = z.strictObject({
  /** How many chose each. Null in a race, where nobody counts. */
  bars: z.array(countSchema).max(CARD_LETTERS.length).nullable(),
  right: z
    .int()
    .min(0)
    .max(CARD_LETTERS.length - 1),
});

/**
 * `ClassSession.board`: what's on the wall, with no name, no score and no answer to a room's question before the
 * teacher shows it.
 * @lintignore Knip's production run doesn't see the script that writes the schools' contract from this.
 */
export const boardSchema = z.object({
  /** Null until the teacher shows it. */
  answer: answerSchema.nullable(),
  /** How many have answered, of how many here. */
  answered: countSchema,
  at: z.int().min(0),
  className: z.string(),
  /** At the end of a round, what the class does together this week. */
  goal: classGoalSchema.nullable().default(null),
  length: z.int().min(1),
  of: countSchema,
  /** Null at the end of a round, and while a lesson is there. */
  question: shaped("RoomQuestionView").nullable(),
  race: raceSchema.nullable(),
  /** One screen of a lesson: the lesson, with only that one in it. */
  screen: shaped("PlayableLesson").nullable(),
  step: boardStepSchema.nullable().default(null),
  /** Goes up with each change, so an older one that arrives late is dropped. */
  turn: z.int(),
  until: z.int(),
});

const turnSchema = z.object({ turn: z.int() });

export type RoomBoard = z.infer<typeof boardSchema>;

const shownSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    at: z.int().min(0).max(MOST_QUESTIONS),
    kind: z.literal("question"),
    length: z.int().min(1).max(MOST_QUESTIONS),
    questionId: uuidSchema(),
    race: raceSchema.nullable(),
    sealed: z.string().max(MOST_SEALED),
  }),
  z.strictObject({
    at: z.int().min(0).max(MOST_SCREENS),
    kind: z.literal("screen"),
    lessonId: uuidSchema(),
    version: z.int().positive(),
  }),
  z.strictObject({
    at: z.int().min(0).max(MOST_SCREENS),
    kind: z.literal("step"),
    /** The shared version on the phone, checked against what the class has. */
    planId: uuidSchema(),
    sessionId: uuidSchema(),
  }),
  z.strictObject({ kind: z.literal("count") }),
  z.strictObject({ answer: answerSchema, kind: z.literal("answer"), race: raceSchema.nullable() }),
  z.strictObject({
    /** Every answer is saved, so the class's goal counts them. */
    isSaved: z.boolean(),
    kind: z.literal("finish"),
    race: raceSchema.nullable(),
  }),
  z.strictObject({ kind: z.literal("nothing") }),
]);

const showOnBoardInput = z.strictObject({
  answered: countSchema,
  classSubjectId: uuidSchema(),
  of: countSchema,
  shown: shownSchema,
  turn: z.int().positive(),
});

export type ShowOnBoard = z.input<typeof showOnBoardInput>;

type Shown = z.output<typeof shownSchema>;

function findQuestion({
  classSubjectId,
  questionId,
  sealed,
}: {
  classSubjectId: string;
  questionId: string;
  sealed: string;
}) {
  const set = openRoomSet(sealed);

  const asked =
    set?.classSubjectId === classSubjectId
      ? listAsked(set).find(({ question }) => question.id === questionId)
      : null;

  return asked ? showToRoom(asked) : null;
}

type Loaded =
  | { isShared: boolean; lesson: PlayableLibraryLesson; length: number; stage: ContentStage | null }
  | { question: RoomQuestionView }
  | { plan: SharedPlan }
  | null;

/** What's to be shown, read before the school's records open. */
async function loadShown({
  classSubjectId,
  shown,
}: {
  classSubjectId: string;
  shown: Shown;
}): Promise<Loaded> {
  if (shown.kind === "question") {
    const question = findQuestion({ ...shown, classSubjectId });
    return question && { question };
  }

  if (shown.kind === "step") {
    const plan = await getSharedPlan(shown.planId);
    return plan && { plan };
  }

  if (shown.kind !== "screen") {
    return null;
  }

  const [loaded, stage] = await Promise.all([
    loadBoardLesson(shown),
    readLessonStage(shown.lessonId),
  ]);

  const step = loaded?.lesson.steps[shown.at];

  return loaded && step
    ? {
        isShared: loaded.isShared,
        length: loaded.lesson.steps.length,
        lesson: { ...loaded.lesson, steps: [step] },
        stage,
      }
    : null;
}

type Said = Pick<
  RoomBoard,
  "answer" | "at" | "goal" | "length" | "question" | "race" | "screen" | "step"
>;

const EMPTY = { answer: null, goal: null, question: null, race: null, screen: null, step: null };

/** What changes on the wall. A count or an answer is about the question that's there. */
function change({
  loaded,
  shown,
  was,
}: {
  loaded: Loaded;
  shown: Exclude<Shown, { kind: "nothing" | "step" }>;
  was: RoomBoard | null;
}): Said | null {
  switch (shown.kind) {
    case "answer":
      return was && { ...was, answer: shown.answer, race: shown.race };
    case "count":
      return was;
    case "finish":
      return { at: 0, length: 1, ...was, ...EMPTY, race: shown.race };
    case "question": {
      const { at, length, race } = shown;

      return loaded && "question" in loaded
        ? { ...EMPTY, at, length, question: loaded.question, race }
        : null;
    }
    case "screen":
      return loaded && "lesson" in loaded
        ? { ...EMPTY, at: shown.at, length: loaded.length, screen: loaded.lesson }
        : null;
    default:
      return shown satisfies never;
  }
}

/** The class's goal of the week ends a round, once everything answered counts in it. */
function readGoal({
  classId,
  db,
  now,
  school: { plan, timeZone },
  shown,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  shown: Shown;
}): Promise<ClassGoal | null> | null {
  return shown.kind === "finish" && shown.isSaved && hasLessons(plan)
    ? readClassGoal({ classId, db, now, timeZone })
    : null;
}

/** A round nobody raced ends with an empty wall, until there's a goal to show. */
function isNothing(
  shown: Shown,
  goal: ClassGoal | null,
): shown is Extract<Shown, { kind: "nothing" }> {
  return shown.kind === "nothing" || (shown.kind === "finish" && !shown.race && !goal);
}

/** Puts something on the class's board, or changes it: what the teacher's phone says, as it happens. */
export const showOnBoard = defineSchoolChange({
  area: "teaching",
  input: showOnBoardInput,
  isPassing: true,
  load: ({ classSubjectId, shown }) => loadShown({ classSubjectId, shown }),
  name: "showOnBoard",
  output: z.object({}),
  run: async (
    { db, loaded, now, school, target },
    { answered, classSubjectId, of, shown, turn },
  ) => {
    const nothing = { after: {}, before: null, output: {} };
    const classId = target.classId ?? "";

    // A test's own questions go on the board in every plan. Our lessons and class plans don't.
    if ((shown.kind === "screen" || shown.kind === "step") && !hasLessons(school.plan)) {
      return refuse("notThere");
    }

    if (
      loaded &&
      "lesson" in loaded &&
      !(await readClassForLesson({ classId, db, loaded, now, school }))
    ) {
      return refuse("notThere");
    }

    const day = getSchoolDay({ now, timeZone: school.timeZone });

    await db
      .insert(tables.classSessions)
      .values({ classSubjectId, day, gradeKey: null, slot: 1 })
      .onConflictDoNothing();

    const { id } = foundRow(
      await db.query.classSessions.findFirst({
        columns: { id: true },
        where: { classSubjectId, day: { eq: day }, gradeKey: { isNull: true }, slot: 1 },
      }),
    );

    await db.execute(sql`SELECT id FROM class_sessions WHERE id = ${id}::uuid FOR UPDATE`);
    const { board } = foundRow(await db.query.classSessions.findFirst({ where: { id } }));

    // A slow line can bring an older one last.
    if (turn <= (turnSchema.safeParse(board).data?.turn ?? 0)) {
      return nothing;
    }

    const was = readBoardJson(board);

    const goal = await readGoal({ classId, db, now, school, shown });

    if (isNothing(shown, goal)) {
      foundRow(
        await db
          .update(tables.classSessions)
          .set({ board: toJson({ turn }) })
          .where(eq(tables.classSessions.id, id))
          .returning({ id: tables.classSessions.id }),
      );

      return nothing;
    }

    const found =
      shown.kind === "step" && loaded && "plan" in loaded
        ? await readBoardStep({ ...shown, classSubjectId, db, plan: loaded.plan })
        : null;

    const said =
      shown.kind === "step"
        ? found && { ...EMPTY, ...found, at: shown.at }
        : change({ loaded, shown, was });

    const next = said && { ...said, goal };

    if (!next) {
      return refuse("notThere");
    }

    const { name } = foundRow(
      await db.query.schoolClasses.findFirst({ columns: { name: true }, where: { id: classId } }),
    );

    foundRow(
      await db
        .update(tables.classSessions)
        .set({
          board: toJson({
            ...next,
            answered,
            className: name,
            of,
            turn,
            until: now.getTime() + SHOWN_FOR_MS,
          } satisfies RoomBoard),
        })
        .where(eq(tables.classSessions.id, id))
        .returning({ id: tables.classSessions.id }),
    );

    return nothing;
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export function readBoardJson(board: unknown): RoomBoard | null {
  return boardSchema.safeParse(board).data ?? null;
}
