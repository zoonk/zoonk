import "server-only";
import { type WorkAnswer } from "@zoonk/db";
import { findScreensToFinish, tallyCompletion } from "../../lesson-player/_utils/completion-steps";
import { type LessonRunTally } from "../../lesson-player/lesson-run";
import {
  getCappedLessonDurationSeconds,
  pauseTiming,
} from "../../player/contracts/completion-duration";
import { type GivenScreens } from "./given-lesson";
import { holdLessonWork } from "./hold-work";
import { isScored } from "./lesson-answers";
import { toJson } from "./to-json";
import { readWorkPlace, toSavedPlace } from "./work-place";

type WorkDb = Parameters<typeof holdLessonWork>[0];

/** What a student did in one try. Nothing here compares, scores or rewards. */
export type FinishedLesson = {
  right: number;
  /** Answers their teacher reads next. */
  waiting: number;
  wrong: number;
};

export type FinishLessonOutcome =
  | { finished: FinishedLesson; status: "finished" }
  /** An answer they gave never arrived, so the lesson goes back to it. */
  | { status: "incomplete" }
  | { status: "notFound" };

function toFinished({
  answers,
  tally,
}: {
  answers: readonly WorkAnswer[];
  tally: LessonRunTally;
}): FinishedLesson {
  return {
    right: tally.correctCount,
    waiting: answers.filter((answer) => answer.verdict === "waiting").length,
    wrong: tally.incorrectCount,
  };
}

/** Finishing twice says the same thing twice and changes nothing. */
export async function finishGivenLesson({
  db,
  given,
  now,
  screens,
  skippedWritingStepIds,
  workId,
}: {
  db: WorkDb;
  /** The lesson and version `screens` were read from. */
  given: { lessonId: string; version: number };
  now: Date;
  screens: GivenScreens;
  skippedWritingStepIds?: string[];
  workId: string;
}): Promise<FinishLessonOutcome> {
  const held = await holdLessonWork(db, workId);

  if (held?.assignment.lessonId !== given.lessonId || held.assignment.version !== given.version) {
    return { status: "notFound" };
  }

  const { answers, work } = held;
  const { timing, ...sitting } = readWorkPlace(work);

  const toFinish = findScreensToFinish({
    runStartedAt: sitting.openedAt,
    screens,
    skippedWritingStepIds,
  });

  if (!toFinish) {
    return { status: "incomplete" };
  }

  const { tally } = tallyCompletion({
    attempts: answers
      .filter((answer) => isScored(answer))
      .map((answer) => ({ isCorrect: answer.verdict === "right", stepId: answer.questionKey })),
    completedStepIds: new Set(
      answers.filter((answer) => !isScored(answer)).map((answer) => answer.questionKey),
    ),
    completionSteps: { ...toFinish, hasLanguagePlan: false },
  });

  const finished = toFinished({ answers, tally });

  if (work.state !== "started") {
    return { finished, status: "finished" };
  }

  if (!tally.isComplete) {
    return { status: "incomplete" };
  }

  const stopped = pauseTiming({ lesson: true, now, timing });

  await db.work.update({
    data: {
      finishedAt: now,
      place: toJson(toSavedPlace({ ...sitting, timing: stopped })),
      seconds: getCappedLessonDurationSeconds({ answers, timing: stopped }),
      state: finished.waiting > 0 ? "handedIn" : "finished",
    },
    where: { id: workId },
  });

  return { finished, status: "finished" };
}
