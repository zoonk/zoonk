import "server-only";
import { randomUUID } from "node:crypto";
import {
  type LearningEvent,
  type StudySessionBlock,
  type TransactionClient,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import {
  type FocusTiming,
  focusTimingSchema,
  pauseTiming,
} from "../../player/contracts/completion-duration";
import {
  lockStudyBlockClocks,
  pauseOtherStudyBlocks,
  pausedBlockTiming,
} from "../../sessions/_utils/block-timing";
import { readBlockPayload } from "../../sessions/block-payload";
import { mergeLearningEventContentIds } from "../../stats/record-learning-event";
import { getRunStudySessionId } from "./lesson-runs";

export function readRunTiming(run: LearningEvent): FocusTiming {
  const saved = isJsonObject(run.contentIds) ? run.contentIds.timing : null;

  return (
    focusTimingSchema.safeParse(saved).data ?? {
      activeAt: run.startedAt.toISOString(),
      elapsedMs: 0,
    }
  );
}

async function resumeBlockTiming({
  block,
  now,
  run,
  tx,
}: {
  block: StudySessionBlock;
  now: Date;
  run: LearningEvent;
  tx: TransactionClient;
}): Promise<FocusTiming> {
  const timing = pausedBlockTiming({ block, now });
  const previous = readRunTiming(run);
  const bound = getString(run.contentIds, "clockBlockId");

  if (previous.clock || (bound && bound !== block.id)) {
    await mergeLearningEventContentIds(tx, run.id, { clockBlockId: block.id, timing: null });
  }

  if (!previous.clock) {
    return timing;
  }

  const handoff = block.startedAt && block.startedAt > run.startedAt ? block.startedAt : now;
  const prior = pauseTiming({ lesson: true, now: handoff, timing: previous });

  return {
    ...timing,
    elapsedMs: timing.elapsedMs + prior.elapsedMs,
    ...(prior.longIntervals && {
      longIntervals: [...prior.longIntervals, ...(timing.longIntervals ?? [])],
    }),
  };
}

/** Caller holds the learner lock; a new player opening replaces the earlier device's interval. */
export async function startLessonClock({
  lessonId,
  run,
  tx,
  userId,
}: {
  lessonId: string;
  run: LearningEvent;
  tx: TransactionClient;
  userId: string;
}): Promise<string | null> {
  const sessionId = getRunStudySessionId(run);

  if (run.endedAt) {
    return null;
  }

  const id = randomUUID();
  const clock = { id, runId: run.id, sequence: 0 };

  if (!sessionId) {
    const now = new Date();
    const paused = pauseTiming({ lesson: true, now, timing: readRunTiming(run) });

    await mergeLearningEventContentIds(tx, run.id, {
      timing: { ...paused, activeAt: now.toISOString(), clock },
    });

    return id;
  }

  const blocks = await tx.query.studySessionBlocks.findMany({
    where: { kind: "learn", lessonId, session: { userId }, sessionId, status: "active" },
  });

  const found =
    blocks.find((block) => {
      const timing = readBlockPayload(block).timing;
      return timing ? timing.activeAt !== null : block.startedAt !== null;
    }) ??
    blocks.find((block) => readBlockPayload(block).timing?.clock?.runId === run.id) ??
    blocks[0];

  if (!found) {
    return null;
  }

  const lockedIds = await lockStudyBlockClocks({ blockId: found.id, tx, userId });
  const block = foundRow(await tx.query.studySessionBlocks.findFirst({ where: { id: found.id } }));
  const now = new Date();
  await pauseOtherStudyBlocks({ blockId: block.id, lockedIds, now, tx });

  const timing = await resumeBlockTiming({ block, now, run, tx });

  foundRow(
    await tx
      .update(tables.studySessionBlocks)
      .set({
        payload: {
          ...readBlockPayload(block),
          timing: { ...timing, activeAt: now.toISOString(), clock },
        },
      })
      .where(eq(tables.studySessionBlocks.id, block.id))
      .returning({ id: tables.studySessionBlocks.id }),
  );

  return id;
}
