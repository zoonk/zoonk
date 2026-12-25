import "server-only";
import { db, foundRow } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { loadPendingBlockMistakes } from "../../mistakes/_utils/practice-block";
import { settleMistakePracticeBlock } from "../../mistakes/_utils/settle-practice-run";
import { hasSpokenAllowance } from "../../mistakes/_utils/spoken-allowance";
import { type BlockPayload, getUnservedMistakeIds, readBlockPayload } from "../block-payload";
import { type FinishStudyBlockResult } from "../finish-study-block";
import { completeBlockMoment } from "./block-completion";
import { type StudySessionRow } from "./study-session-access";

async function completeMistakeBlock({
  block,
  payload,
  session,
  timeZone,
  userId,
}: {
  block: StudySessionRow["blocks"][number];
  payload: BlockPayload;
  session: StudySessionRow;
  timeZone: string;
  userId: string;
}): Promise<
  { payload: BlockPayload; status: "ready" } | { status: "blockFinished" | "unanswered" }
> {
  if (block.status === "skipped") {
    return { status: "blockFinished" };
  }

  if (block.status === "completed") {
    return { payload, status: "ready" };
  }

  const { replays } = await loadPendingBlockMistakes({
    blockId: block.id,
    mistakeIds: getUnservedMistakeIds(payload),
    userId,
  });

  const pending = [...replays.values()].filter((replay) => replay !== null);

  if (
    pending.some(
      (replay) => replay.kind !== "lesson" || replay.lesson.step.kind !== "spokenAnswer",
    ) ||
    (pending.length > 0 && (await hasSpokenAllowance(userId)))
  ) {
    return { status: "unanswered" };
  }

  const completed = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const current = foundRow(
      await tx.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
    );

    if (current.status === "completed") {
      return unchanged(readBlockPayload(current));
    }

    if (current.status === "skipped") {
      return unchanged(null);
    }

    return settleMistakePracticeBlock(tx, {
      block: current,
      goalId: session.goalId,
      timeZone,
      userId,
    });
  });

  return completed ? { payload: completed, status: "ready" } : { status: "blockFinished" };
}

export async function finishMistakeBlock(
  input: Parameters<typeof completeMistakeBlock>[0],
): Promise<FinishStudyBlockResult> {
  const completed = await completeMistakeBlock(input);

  if (completed.status !== "ready") {
    return { status: completed.status };
  }

  const { block, session, timeZone, userId } = input;

  const progress = await db.query.userProgress.findFirst({
    columns: { totalBrainPower: true },
    where: { userId },
  });

  // The notebook run already paid its answer rewards as it went.
  const completion = await completeBlockMoment({
    block,
    brainPowerBefore: Number(progress?.totalBrainPower ?? 0),
    energy: null,
    payload: completed.payload,
    result: {
      brainPower: 0,
      capsulesOpened: 0,
      checkpoint: null,
      correct: 0,
      finishedChapter: null,
      netScore: null,
      topHyperdrive: 0,
      total: 0,
    },
    sessionId: session.id,
    timeZone,
    userId,
  });

  return { completion, status: "ready" };
}
