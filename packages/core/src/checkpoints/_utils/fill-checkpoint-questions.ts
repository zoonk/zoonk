import "server-only";
import { type Goal, type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { isCallCheckpoint, readBlockPayload } from "../../sessions/block-payload";
import { getCheckpointMinutes } from "../checkpoint-minutes";
import {
  CHECKPOINT_QUESTIONS,
  MIN_CHECKPOINT_QUESTIONS,
  WEEKLY_TRICKSTER_QUESTIONS,
  getPassMark,
} from "../checkpoint-rules";
import { loadBossQuestions } from "./load-boss";

function asksCheckpointQuestions({
  goal,
  payload,
}: {
  goal: Pick<Goal, "kind"> | null;
  payload: ReturnType<typeof readBlockPayload>;
}): boolean {
  const { checkpoint } = payload;

  return (
    checkpoint !== null &&
    !checkpoint.mock &&
    !isCallCheckpoint({ checkpoint, goalKind: goal?.kind })
  );
}

/** `afterWriting` permits the minimum playable size after generation ends; otherwise wait for all planned questions. */
export async function fillCheckpointQuestions({
  afterWriting = false,
  block,
  goal,
  tx = prisma,
  userId,
}: {
  afterWriting?: boolean;
  block: Pick<StudySessionBlock, "id" | "payload" | "startedAt">;
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind"> | null;
  tx?: TransactionClient;
  userId: string;
}): Promise<boolean> {
  const payload = readBlockPayload(block);
  const { checkpoint, skillIds } = payload;
  const examBlueprintId = goal?.examBlueprintId ?? null;

  if (
    !checkpoint ||
    !asksCheckpointQuestions({ goal, payload }) ||
    block.startedAt !== null ||
    payload.itemIds.length >= MIN_CHECKPOINT_QUESTIONS
  ) {
    return true;
  }

  const target =
    checkpoint.weeklyActivity === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : CHECKPOINT_QUESTIONS;

  const selection = await loadBossQuestions({
    examBlueprintId,
    listeningSkillIds: goal ? await loadListeningSkillIds(goal.id, tx) : new Set(),
    skillIds,
    tx,
    userId,
  });

  const itemIds = selection.itemIds.slice(0, target);

  if (itemIds.length < (afterWriting ? MIN_CHECKPOINT_QUESTIONS : target)) {
    return false;
  }

  await tx.studySessionBlock.update({
    data: {
      estimatedMinutes: getCheckpointMinutes(itemIds.length),
      payload: {
        ...payload,
        checkpoint: { ...checkpoint, passMark: getPassMark(itemIds.length) },
        itemIds,
      },
    },
    where: { id: block.id },
  });

  return true;
}
