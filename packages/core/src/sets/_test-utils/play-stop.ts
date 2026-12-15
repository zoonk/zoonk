import { prisma } from "@zoonk/db";
import { pickInBlock } from "../../_test-utils/shown-choice";
import { stepOfKind } from "../../lesson-player/_test-utils/playable-lesson-setup";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { answerStudyQuestion } from "../../sessions/answer-study-question";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { finishStudyBlock } from "../../sessions/finish-study-block";
import { getGoalNext } from "../get-goal-next";
import { type GoalNext } from "../set-contract";
import { startStop } from "../start-stop";
import { SET_ZONE } from "./set-goal";

type SetNext = Extract<GoalNext, { status: "set" }>;

export function expectSet(next: GoalNext | undefined): SetNext {
  if (next?.status !== "set") {
    throw new Error(`Expected a set, got ${JSON.stringify(next)}`);
  }

  return next;
}

/** The id of the set the goal's next stops are in, which a client sends back with a stop. */
export async function readSetId(goalId: string): Promise<string> {
  const read = await getGoalNext({ goalId, timeZone: SET_ZONE });
  return expectSet(read.status === "ready" ? read.next : undefined).set.id;
}

/** Starts a stop the way a client does, from the set it read, and fails the test when it doesn't start. */
export async function startedStop({
  goalId,
  setId,
  stopKey,
}: {
  goalId: string;
  setId?: string;
  stopKey: string;
}) {
  const result = await startStop({
    goalId,
    setId: setId ?? (await readSetId(goalId)),
    stopKey,
    timeZone: SET_ZONE,
  });

  if (result.status !== "started") {
    throw new Error(`Expected the stop to start, got ${JSON.stringify(result)}`);
  }

  return { ...result, next: expectSet(result.next) };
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
  timeZone = SET_ZONE,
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
    input: { runId, timeZone: play.timeZone ?? SET_ZONE },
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
  const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });
  const itemIds = getBlockItemIds(readBlockPayload(block));
  const items = await prisma.item.findMany({ where: { id: { in: itemIds } } });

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
        timeZone: SET_ZONE,
      },
      sessionId,
    });
  }

  const finished = await finishStudyBlock({ blockId, input: { timeZone: SET_ZONE }, sessionId });

  if (finished.status !== "ready") {
    throw new Error(`Expected the block to finish, got ${finished.status}`);
  }

  return { completion: finished.completion, itemIds };
}
