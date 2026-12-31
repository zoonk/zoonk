import { db, foundRow } from "@zoonk/db";
import { pickInBlock } from "../../_test-utils/shown-choice";
import { stepOfKind } from "../../lesson-player/_test-utils/playable-lesson-setup";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { answerStudyQuestion } from "../../sessions/answer-study-question";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { finishStudyBlock } from "../../sessions/finish-study-block";
import { getGoalNext } from "../get-goal-next";
import { type GoalNext } from "../goal-next-contract";
import { skipStop } from "../skip-stop";
import { startStop } from "../start-stop";
import { PATH_ZONE } from "./path-goal";

type StudyNext = Extract<GoalNext, { status: "study" }>;

export function expectStudy(next: GoalNext | undefined): StudyNext {
  if (next?.status !== "study") {
    throw new Error(`Expected a block to study, got ${JSON.stringify(next)}`);
  }

  return next;
}

export async function readNext(goalId: string): Promise<StudyNext> {
  const read = await getGoalNext({ goalId, timeZone: PATH_ZONE });
  return expectStudy(read.status === "ready" ? read.next : undefined);
}

export async function startedStop({ goalId, stopKey }: { goalId: string; stopKey: string }) {
  const result = await startStop({ goalId, stopKey, timeZone: PATH_ZONE });

  if (result.status !== "started") {
    throw new Error(`Expected the stop to start, got ${JSON.stringify(result)}`);
  }

  return { ...result, next: expectStudy(result.next) };
}

/**
 * Starts the goal's next stop when it's played as a block of questions, and reads the block it
 * made.
 */
export async function openedNextBlock(goalId: string) {
  const { nextKey, review } = await readNext(goalId);
  const { opening } = await startedStop({ goalId, stopKey: nextKey ?? "" });

  if (opening.kind !== "session" || !opening.blockId) {
    throw new Error("Expected the stop to open as a block");
  }

  const ids = { blockId: opening.blockId, sessionId: opening.sessionId };

  const block = foundRow(
    await db.query.studySessionBlocks.findFirst({ where: { id: ids.blockId } }),
  );

  const { lessonQuestions = [], screens = [] } = readBlockPayload(block);
  return { ids, lessonQuestions, nextKey, review, screens };
}

export async function skippedStop({ goalId, stopKey }: { goalId: string; stopKey: string }) {
  const result = await skipStop({ goalId, stopKey, timeZone: PATH_ZONE });

  if (result.status !== "skipped") {
    throw new Error(`Expected the stop to be skipped, got ${JSON.stringify(result)}`);
  }

  return result;
}

type Step = { id: string; kind: string };

type LessonPlay = {
  lessonId: string;
  /** The study session the lesson's block belongs to, which Main's start sends with it. */
  sessionId?: string;
  steps: Step[];
  timeZone?: string;
};

/** Opens a lesson in the player and answers its check, leaving the run open. */
export async function answerLessonCheck({
  lessonId,
  sessionId,
  steps,
  timeZone = PATH_ZONE,
}: LessonPlay) {
  const started = await startLibraryLesson({
    input: { studySessionId: sessionId, timeZone },
    lessonId,
  });

  const runId = started.status === "started" ? started.run.runId : "";

  await checkLessonStep({
    input: { answer: { kind: "check", optionId: "likely" }, durationMs: 4000, runId, timeZone },
    stepId: stepOfKind(steps, "check").id,
  });

  return runId;
}

/** Plays a started lesson through the player to its end. */
export async function playLesson(play: LessonPlay) {
  const runId = await answerLessonCheck(play);

  return completeLibraryLesson({
    input: { runId, timeZone: play.timeZone ?? PATH_ZONE },
    lessonId: play.lessonId,
  });
}

/** Answers every question of a started block, right unless told otherwise, then finishes it as its screen does. */
export async function playBlock({
  blockId,
  right = true,
  sessionId,
}: {
  blockId: string;
  right?: boolean;
  sessionId: string;
}) {
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
  const itemIds = getBlockItemIds(readBlockPayload(block));
  const items = await db.query.items.findMany({ where: { id: { in: [...itemIds] } } });

  for (const itemId of itemIds) {
    const item = items.find((row) => row.id === itemId);

    if (!item) {
      throw new Error(`Block ${blockId} asks a question that doesn't exist`);
    }

    // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
    await answerStudyQuestion({
      blockId,
      input: {
        answer: pickInBlock({ blockId, item, right }),
        durationMs: 3000,
        itemId,
        timeZone: PATH_ZONE,
      },
      sessionId,
    });
  }

  const finished = await finishStudyBlock({ blockId, input: { timeZone: PATH_ZONE }, sessionId });

  if (finished.status !== "ready") {
    throw new Error(`Expected the block to finish, got ${finished.status}`);
  }

  return { completion: finished.completion, itemIds };
}
