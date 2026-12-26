import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { advanceLessonPlace } from "../../lesson-player/_utils/advance-lesson-place";
import {
  type LessonStepCheckResult,
  lessonStepAnswerSchema,
  lessonStepCheckInputSchema,
  lessonStepCheckResultSchema,
} from "../../lesson-player/contract";
import { type LessonPlace, lessonPlaceSchema } from "../../lesson-player/lesson-place-contract";
import { defineOwnChange } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { type TeamsActor } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { answerScreen } from "./_utils/answer-screen";
import { type LoadedLesson, getGivenSeed, loadScreen, loadToPlay } from "./_utils/given-content";
import { toSavedAnswer } from "./_utils/own-answers";
import { countTime, getRound, holdPart, readPlace } from "./_utils/own-part";
import { toJson } from "./_utils/to-json";
import { type OpenedLesson, getGivenId, openGivenLesson } from "./given";
import { type OwnRun, toOwnRun } from "./own-run";
import { fixVersion, holdOpenedPart, isOnScreen, pinLessons } from "./start-course";

const lessonAt = { lessonId: uuidSchema(), version: z.int().positive() };
const inGiven = { givenId: uuidSchema(), ...lessonAt };

/** What arrives from an earlier go at a check is too late to count. */
export const inRound = { ...inGiven, round: z.int().positive() };

type Asking = { actor: TeamsActor; db: OwnDb; tx: TransactionClient };

export async function openForChange(
  { actor, db, tx }: Asking,
  asked: Parameters<typeof openGivenLesson>[1],
): Promise<OpenedLesson> {
  const { organizationId } = actor;
  const opened = await openGivenLesson({ client: tx, db, organizationId }, asked);
  return opened ?? notThere();
}

/**
 * Whoever opens a lesson is only looking until their first answer or second screen, so opening one they haven't
 * started keeps nothing. Coming back to one starts its clock and keeps its version another year.
 */
export const openLesson = defineOwnChange({
  input: z.strictObject(inGiven),
  load: loadToPlay,
  name: "openLesson",
  output: z.object({ run: z.custom<OwnRun>().nullable() }),
  run: async ({ loaded, now, ...asking }, { version, ...named }) => {
    const { db, tx } = asking;
    const { lesson } = await openForChange(asking, { ...named, version });
    const { part } = lesson;

    if (!loaded) {
      return notThere();
    }

    if (!part) {
      return { run: null };
    }

    const isTheirs =
      part.lessonVersion === null
        ? await fixVersion({ db, now, tx }, { lesson, version })
        : isOnScreen({ part }, { lesson, version });

    if (!isTheirs) {
      return notThere();
    }

    // A version is always held before the part that shows it, or two requests at once wait for each other.
    await pinLessons(tx, { lessons: [{ id: lesson.id, version }], now });
    const held = await holdPart(tx, { db, partId: part.id });

    if (!held) {
      return { run: null };
    }

    if (!isOnScreen(held, { lesson, version })) {
      return notThere();
    }

    if (!held.part.doneAt) {
      await db
        .update(tables.teamsOwnParts)
        .set({ lastSeenAt: now })
        .where(eq(tables.teamsOwnParts.id, part.id));
    }

    return { run: await toOwnRun({ held, loaded }) };
  },
});

export const answerOutcomeSchema = z.union([
  z.object({
    result: z.custom<LessonStepCheckResult>(
      (value) => lessonStepCheckResultSchema.safeParse(value).success,
    ),
    status: z.literal("checked"),
  }),
  z.object({ status: z.enum(["invalid", "notFound", "runEnded"]) }),
]);

export const answerLesson = defineOwnChange({
  input: z.strictObject({
    ...inRound,
    answer: lessonStepAnswerSchema,
    attemptId: uuidSchema(),
    retryRound: lessonStepCheckInputSchema.shape.retryRound,
    stepId: uuidSchema(),
  }),
  load: async ({ stepId }) => {
    // Taken before the screen is read, which can reorder two answers sent together.
    const receivedAt = new Date();
    return { receivedAt, screen: await loadScreen(stepId) };
  },
  name: "answerLesson",
  output: z.object({ outcome: answerOutcomeSchema }),
  run: async (
    { loaded: { receivedAt, screen }, now, ...asking },
    { answer, attemptId, retryRound, round, stepId, version, ...named },
  ) => {
    const { actor, db, tx } = asking;

    if (screen?.row.lessonId !== named.lessonId || screen.row.version !== version) {
      return notThere();
    }

    const opened = await openForChange(asking, { ...named, version });
    const { answers, part } = await holdOpenedPart({ actor, db, now, opened, tx, version });

    if (round !== getRound(part)) {
      return { outcome: { status: "runEnded" as const } };
    }

    const { keep, outcome } = await answerScreen({
      answers,
      isDone: part.doneAt !== null,
      receivedAt,
      screen,
      seed: getGivenSeed({
        givenId: getGivenId(opened),
        lessonId: named.lessonId,
        round,
        userId: actor.userId,
      }),
      sent: { answer, attemptId, retryRound },
      startedAt: part.createdAt,
    });

    if (!keep) {
      return { outcome };
    }

    const count =
      (
        await db
          .insert(tables.teamsOwnAnswers)
          .values([
            {
              ...toSavedAnswer(keep),
              createdAt: receivedAt,
              id: attemptId,
              partId: part.id,
              stepId,
              try: round,
            },
          ])
          .onConflictDoNothing()
      ).rowCount ?? 0;

    // Another screen, or somebody else, already has that id.
    if (count === 0) {
      return { outcome: { status: "invalid" as const } };
    }

    await db
      .update(tables.teamsOwnParts)
      .set({ ...countTime(part, { now }), ...leaveExercise(readPlace(part), stepId) })
      .where(eq(tables.teamsOwnParts.id, part.id));

    return { outcome };
  },
});

function leaveExercise(place: LessonPlace | undefined, stepId: string) {
  if (place?.stepId !== stepId || place.view !== "exercise") {
    return {};
  }

  const { draft: _draft, ...rest } = place;
  return { place: toJson({ ...rest, view: "debrief" }) };
}

function isLooking(place: LessonPlace, { lesson: { steps } }: LoadedLesson): boolean {
  return (
    place.stepId === steps[0]?.id &&
    place.guesses.length === 0 &&
    place.examples.length === 0 &&
    place.samples.length === 0 &&
    place.draft === undefined
  );
}

const movedSchema = z.object({ status: z.enum(["ignored", "updated"]) });

export const keepPlace = defineOwnChange({
  input: z.strictObject({ ...inRound, place: lessonPlaceSchema }),
  load: loadToPlay,
  name: "keepPlace",
  output: movedSchema,
  run: async ({ loaded, now, ...asking }, { place, round, version, ...named }) => {
    const { actor, db, tx } = asking;
    const opened = await openForChange(asking, { ...named, version });

    if (!loaded || (!opened.lesson.part && isLooking(place, loaded))) {
      return { status: "ignored" as const };
    }

    const { part } = await holdOpenedPart({ actor, db, now, opened, tx, version });
    const earlier = readPlace(part);

    const next =
      part.doneAt || round !== getRound(part)
        ? null
        : advanceLessonPlace({
            place,
            places: earlier ? [earlier] : [],
            steps: loaded.screens.rows,
          });

    if (!next) {
      return { status: "ignored" as const };
    }

    await db
      .update(tables.teamsOwnParts)
      .set({ ...countTime(part, { now }), place: toJson(next) })
      .where(eq(tables.teamsOwnParts.id, part.id));

    return { status: "updated" as const };
  },
});

export const keepClock = defineOwnChange({
  input: z.strictObject({
    givenId: uuidSchema(),
    lessonId: uuidSchema(),
    state: z.enum(["paused", "running"]),
  }),
  name: "keepClock",
  output: movedSchema,
  run: async ({ now, ...asking }, { state, ...named }) => {
    const { db, tx } = asking;
    const { lesson } = await openForChange(asking, named);
    const held = lesson.part && (await holdPart(tx, { db, partId: lesson.part.id }));

    if (!held || held.part.doneAt) {
      return { status: "ignored" as const };
    }

    await db
      .update(tables.teamsOwnParts)
      .set(countTime(held.part, { isLeaving: state === "paused", now }))
      .where(eq(tables.teamsOwnParts.id, held.part.id));

    return { status: "updated" as const };
  },
});
