import "server-only";
import {
  type StudySessionBlock,
  type TransactionClient,
  eq,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { pauseTiming } from "../../player/contracts/completion-duration";
import { type BlockPayload, readBlockPayload } from "../block-payload";

/** Includes legacy active-block start time when no focus clock was recorded. */
export function getBlockElapsedMs({ block, now }: { block: StudySessionBlock; now: Date }): number {
  return pausedBlockTiming({ block, now }).elapsedMs;
}

export function pausedBlockTiming({
  block,
  now,
}: {
  block: StudySessionBlock;
  now: Date;
}): NonNullable<BlockPayload["timing"]> {
  const timing = readBlockPayload(block).timing ?? {
    activeAt: block.startedAt?.toISOString() ?? null,
    elapsedMs: 0,
  };

  return pauseTiming({ lesson: block.kind === "learn", now, timing });
}

/**
 * Caller holds the progress lock; acquire blocks in id order before any session locks. Locks only
 * blocks that pausing changes: blocks stay active across days, so a learner gathers many whose
 * clocks already stopped.
 */
export async function lockStudyBlockClocks({
  blockId,
  tx,
  userId,
}: {
  blockId: string;
  tx: TransactionClient;
  userId: string;
}): Promise<string[]> {
  const blocks = (
    await tx.execute<{ id: string }>(sql`
    SELECT block.id FROM study_session_blocks AS block
    JOIN study_sessions AS session ON session.id = block.session_id
    WHERE session.user_id = ${userId}::uuid
      AND (
        block.id = ${blockId}::uuid
        OR block.payload #>> '{timing,activeAt}' IS NOT NULL
        OR (
          block.status = 'active'
          AND (block.payload #>> '{timing}' IS NULL OR block.payload #>> '{timing,clock}' IS NOT NULL)
        )
      )
    ORDER BY block.id FOR UPDATE OF block
  `)
  ).rows;

  return blocks.map((block) => block.id);
}

/** Pausing preserves answers and accrued focus time. */
async function pauseStudyBlocks({
  ids,
  now,
  tx,
}: {
  ids: readonly string[];
  now: Date;
  tx: TransactionClient;
}): Promise<void> {
  const blocks = await tx.query.studySessionBlocks.findMany({ where: { id: { in: [...ids] } } });

  await Promise.all(
    blocks.map((block) =>
      tx
        .update(tables.studySessionBlocks)
        .set({
          payload: {
            ...readBlockPayload(block),
            timing: { ...pausedBlockTiming({ block, now }), clock: null },
          },
        })
        .where(eq(tables.studySessionBlocks.id, block.id))
        .returning()
        .then(foundRow),
    ),
  );
}

export function pauseOtherStudyBlocks({
  blockId,
  lockedIds,
  now,
  tx,
}: {
  blockId: string;
  lockedIds: readonly string[];
  now: Date;
  tx: TransactionClient;
}): Promise<void> {
  return pauseStudyBlocks({ ids: lockedIds.filter((id) => id !== blockId), now, tx });
}

/** Caller holds the progress lock; a run leaving its session stops the block clocks it ran there. */
export async function pauseRunBlockClocks({
  now,
  runId,
  tx,
  userId,
}: {
  now: Date;
  runId: string;
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  const held = (
    await tx.execute<{ id: string }>(sql`
    SELECT block.id FROM study_session_blocks AS block
    JOIN study_sessions AS session ON session.id = block.session_id
    WHERE session.user_id = ${userId}::uuid
      AND block.status = 'active'
      AND block.payload #>> '{timing,clock,runId}' = ${runId}
    ORDER BY block.id FOR UPDATE OF block
  `)
  ).rows;

  await pauseStudyBlocks({ ids: held.map((block) => block.id), now, tx });
}

export function getCreditedBlockSeconds({
  elapsedMs,
  estimatedMinutes,
  measuredMs = elapsedMs,
}: {
  elapsedMs: number;
  estimatedMinutes: number | null;
  measuredMs?: number;
}): number {
  const budgetMs = (estimatedMinutes ?? 0) * 2 * MS_PER_MINUTE;
  return Math.round(Math.min(elapsedMs, measuredMs, budgetMs) / MS_PER_SECOND);
}
