import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type StudySessionRow } from "../../sessions/_utils/study-session-access";
import { type StopBlockData } from "./stop-blocks";

/**
 * The record of what a goal's learner did on a local day, made by the first write that needs it.
 * Blocks the previous release laid out for the day and nobody started are passed over, so the day
 * holds only what the learner chose to start.
 */
export async function ensureDayRecord(
  tx: TransactionClient,
  { goal, today }: { goal: Goal; today: Date },
): Promise<StudySessionRow> {
  const key = { goalId: goal.id, localDate: today, userId: goal.userId };

  const record = await tx.studySession.upsert({
    create: key,
    update: {},
    where: { userGoalDate: key },
  });

  await tx.studySessionBlock.updateMany({
    data: { status: "skipped" },
    where: { sessionId: record.id, startedAt: null, status: "pending", stop: null },
  });

  const blocks = await tx.studySessionBlock.findMany({
    orderBy: { position: "asc" },
    where: { sessionId: record.id },
  });

  return { ...record, blocks, goal };
}

/** Adds a block at the end of the day's record, where the stop that starts it will find it. */
export async function appendBlock(
  tx: TransactionClient,
  { block, record }: { block: StopBlockData; record: StudySessionRow },
): Promise<StudySessionRow> {
  const position = Math.max(-1, ...record.blocks.map((row) => row.position)) + 1;

  const created = await tx.studySessionBlock.create({
    data: { ...block, position, sessionId: record.id },
  });

  return { ...record, blocks: [...record.blocks, created] };
}
