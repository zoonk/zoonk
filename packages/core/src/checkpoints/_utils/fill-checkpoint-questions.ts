import "server-only";
import {
  type Goal,
  type StudySessionBlock,
  type TransactionClient,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { isCallCheckpoint, readBlockPayload } from "../../sessions/block-payload";
import { getCheckpointMinutes } from "../checkpoint-minutes";
import { FIGHT_QUESTIONS, MIN_FIGHT_QUESTIONS, getPassMark } from "../checkpoint-rules";
import { loadFightQuestions } from "./fight-questions";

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
  tx = db,
  userId,
}: {
  afterWriting?: boolean;
  block: Pick<StudySessionBlock, "id" | "payload" | "startedAt">;
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "primaryCourseId" | "userId"> | null;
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
    payload.itemIds.length >= MIN_FIGHT_QUESTIONS
  ) {
    return true;
  }

  const { itemIds } = await loadFightQuestions({
    bank: await loadQuestionBank({ goal, tx }),
    examBlueprintId,
    listeningSkillIds: goal ? await loadListeningSkillIds(goal.id, tx) : new Set(),
    skillIds,
    tx,
    userId,
  });

  if (itemIds.length < (afterWriting ? MIN_FIGHT_QUESTIONS : FIGHT_QUESTIONS)) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.studySessionBlocks)
      .set({
        estimatedMinutes: getCheckpointMinutes(itemIds.length),
        payload: {
          ...payload,
          checkpoint: { ...checkpoint, passMark: getPassMark(itemIds.length) },
          itemIds,
        },
      })
      .where(eq(tables.studySessionBlocks.id, block.id))
      .returning({ id: tables.studySessionBlocks.id }),
  );

  return true;
}
