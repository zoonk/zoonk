import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { type BlockPayload, readBlockPayload } from "../block-payload";

/** Includes legacy active-block start time when no focus clock was recorded. */
export function getBlockElapsedMs({
  block,
  now,
}: {
  block: Pick<StudySessionBlock, "id" | "payload" | "startedAt">;
  now: Date;
}): number {
  const timing = readBlockPayload(block).timing;
  const activeAt = timing ? timing.activeAt : block.startedAt?.toISOString();
  const elapsed = activeAt ? Math.max(0, now.getTime() - new Date(activeAt).getTime()) : 0;
  return (timing?.elapsedMs ?? 0) + elapsed;
}

export function readFocusedBlockSeconds(
  block: StudySessionBlock,
  endedAt: Date | null = block.completedAt,
): number | null {
  if (!endedAt || (!block.startedAt && !readBlockPayload(block).timing)) {
    return null;
  }

  return Math.round(getBlockElapsedMs({ block, now: endedAt }) / MS_PER_SECOND);
}

export function pausedBlockTiming({
  block,
  now,
}: {
  block: StudySessionBlock;
  now: Date;
}): NonNullable<BlockPayload["timing"]> {
  return {
    ...readBlockPayload(block).timing,
    activeAt: null,
    elapsedMs: getBlockElapsedMs({ block, now }),
  };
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
  const blocks = await tx.$queryRaw<{ id: string }[]>`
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
  `;

  return blocks.map((block) => block.id);
}

/** Pausing preserves answers and accrued focus time. */
export async function pauseOtherStudyBlocks({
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
  const blocks = await tx.studySessionBlock.findMany({
    where: { id: { in: lockedIds.filter((id) => id !== blockId) } },
  });

  await Promise.all(
    blocks.map((block) =>
      tx.studySessionBlock.update({
        data: {
          payload: {
            ...readBlockPayload(block),
            timing: { ...pausedBlockTiming({ block, now }), clock: null },
          },
        },
        where: { id: block.id },
      }),
    ),
  );
}

export function getCreditedBlockMinutes({
  completedAt,
  estimatedMinutes,
  startedAt,
}: {
  completedAt: Date | null;
  estimatedMinutes: number;
  startedAt: Date | null;
}): number {
  if (!completedAt) {
    return 0;
  }

  if (!startedAt) {
    return estimatedMinutes;
  }

  const minutes = (completedAt.getTime() - startedAt.getTime()) / MS_PER_MINUTE;
  return Math.min(Math.max(0, minutes), estimatedMinutes * 2);
}
