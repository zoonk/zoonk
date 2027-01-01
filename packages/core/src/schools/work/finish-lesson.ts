import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { startSchedule } from "../../language/words/word-schedule";
import { findScreensToFinish, tallyCompletion } from "../../lesson-player/_utils/completion-steps";
import { type LessonRunTally } from "../../lesson-player/lesson-run";
import {
  getCappedLessonDurationSeconds,
  pauseTiming,
} from "../../player/contracts/completion-duration";
import { oweTallies } from "../results/owe-tallies";
import { type GivenScreens } from "./given-lesson";
import { holdGivenLesson } from "./hold-work";
import { type LessonAnswerRow, isScored } from "./lesson-answers";
import { readSavedAnswer } from "./saved-answer";
import { toJson } from "./to-json";
import { type WorkPlace, readWorkPlace, toSavedPlace } from "./work-place";

type WorkDb = Parameters<typeof holdGivenLesson>[0];

/**
 * What a student did in one try. Nothing here compares, scores or rewards. Fields and not a schema: the phone
 * apps' contract gives a schema two operations share a name of its own, and these have each operation's.
 */
export const finishedLessonFields = {
  right: z.int(),
  /** Answers their teacher reads next. */
  waiting: z.int(),
  wrong: z.int(),
};
export type FinishedLesson = z.output<z.ZodObject<typeof finishedLessonFields>>;

export type FinishLessonOutcome =
  | { finished: FinishedLesson; status: "finished" }
  /** An answer they gave never arrived, so the lesson goes back to it. */
  | { status: "incomplete" }
  | { status: "notFound" };

function toFinished({
  answers,
  tally,
}: {
  answers: readonly LessonAnswerRow[];
  tally: LessonRunTally;
}): FinishedLesson {
  return {
    right: tally.correctCount,
    waiting: answers.filter((answer) => answer.verdict === "waiting").length,
    wrong: tally.incorrectCount,
  };
}

/**
 * Kinds of screen that came after the oldest app in the stores (`apps/store-builds.json`), which can't show them.
 * An app says which ones it left out and a lesson is a student's record, so only these are taken at its word.
 */
const KINDS_OLD_APPS_LACK: ReadonlySet<string> = new Set();

/** What one try did, once every screen that asks something was answered. Null while one still waits. */
export function tallyLessonTry({
  answers,
  openedAt,
  screens,
  skippedWritingStepIds,
  unplayableStepIds,
}: {
  answers: readonly LessonAnswerRow[];
  openedAt: Date;
  screens: GivenScreens;
  skippedWritingStepIds?: string[];
  /** Screens an app older than the lesson can't show. */
  unplayableStepIds?: string[];
}): { finished: FinishedLesson; isComplete: boolean } | null {
  const toFinish = findScreensToFinish({
    runStartedAt: openedAt,
    screens,
    skippedWritingStepIds,
    unplayableStepIds: screens.steps
      .filter(({ id, kind }) => unplayableStepIds?.includes(id) && KINDS_OLD_APPS_LACK.has(kind))
      .map(({ id }) => id),
  });

  if (!toFinish) {
    return null;
  }

  const tally = tallyCompletion({
    attempts: answers
      .filter((answer) => isScored(answer))
      .map((answer) => ({
        isCorrect: answer.verdict === "right",
        score: readSavedAnswer(answer.answer).score,
        stepId: answer.questionKey,
      })),
    completedStepIds: new Set(
      answers.filter((answer) => !isScored(answer)).map((answer) => answer.questionKey),
    ),
    completionSteps: { ...toFinish, hasLanguagePlan: false },
  });

  return { finished: toFinished({ answers, tally }), isComplete: tally.isComplete };
}

/** The time in it, by our clock: paused while it's out of sight, and without what nobody was there for. */
export function stopSitting({
  answers,
  now,
  schoolLanguage,
  sitting,
}: {
  answers: readonly LessonAnswerRow[];
  now: Date;
  schoolLanguage?: boolean;
  sitting: WorkPlace;
}): { seconds: number; sitting: WorkPlace } {
  const timing = pauseTiming({ lesson: true, now, timing: sitting.timing });

  return {
    seconds: getCappedLessonDurationSeconds({ answers, schoolLanguage, timing }),
    sitting: { ...sitting, timing },
  };
}

/** Finishing twice says the same thing twice and changes nothing. */
export async function finishGivenLesson({
  db,
  given,
  now,
  screens,
  timeZone,
  skippedWritingStepIds,
  unplayableStepIds,
  workId,
}: {
  db: WorkDb;
  timeZone: string;
  /** The lesson and version `screens` were read from. */
  given: { lessonId: string; version: number };
  now: Date;
  screens: GivenScreens;
  skippedWritingStepIds?: string[];
  /** Screens an app older than the lesson can't show. */
  unplayableStepIds?: string[];
  workId: string;
}): Promise<FinishLessonOutcome> {
  const held = await holdGivenLesson(db, { given, workId });

  if (!held) {
    return { status: "notFound" };
  }

  const { answers, work } = held;
  const sitting = readWorkPlace(work);
  const { openedAt } = sitting;

  const tallied = tallyLessonTry({
    answers,
    openedAt,
    screens,
    skippedWritingStepIds,
    unplayableStepIds,
  });

  if (!tallied) {
    return { status: "incomplete" };
  }

  const { finished, isComplete } = tallied;

  if (work.state !== "started") {
    return { finished, status: "finished" };
  }

  if (!isComplete) {
    return { status: "incomplete" };
  }

  if (screens.words.length > 0) {
    const schedule = startSchedule(getDateInTimeZone({ date: now, timeZone }));

    await db
      .insert(tables.studentWords)
      .values(
        screens.words.map(({ id, word, targetLanguage }) => ({
          ...schedule,
          language: targetLanguage,
          learnedAt: now,
          personId: work.personId,
          text: word,
          wordId: id,
        })),
      )
      .onConflictDoNothing();
  }

  const stopped = stopSitting({ answers, now, schoolLanguage: screens.schoolLanguage, sitting });

  foundRow(
    await db
      .update(tables.works)
      .set({
        finishedAt: now,
        place: toJson(toSavedPlace(stopped.sitting)),
        seconds: stopped.seconds,
        state: finished.waiting > 0 ? "handedIn" : "finished",
      })
      .where(eq(tables.works.id, workId))
      .returning({ id: tables.works.id }),
  );

  await oweTallies(db, { assignmentIds: [work.assignmentId] });

  return { finished, status: "finished" };
}
