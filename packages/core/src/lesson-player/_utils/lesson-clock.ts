import "server-only";
import { randomUUID } from "node:crypto";
import {
  type LearningEvent,
  type StudySessionBlock,
  type TransactionClient,
  and,
  found,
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

  const blocks = await tx.orm.public.StudySessionBlock.where((row) =>
    and(
      row.kind.eq("learn"),
      row.lessonId.eq(lessonId),
      row.session.some((session) => session.userId.eq(userId)),
      row.sessionId.eq(sessionId),
      row.status.eq("active"),
    ),
  ).all();

  const running =
    blocks.find((block) => {
      const timing = readBlockPayload(block).timing;
      return timing ? timing.activeAt !== null : block.startedAt !== null;
    }) ??
    blocks.find((block) => readBlockPayload(block).timing?.clock?.runId === run.id) ??
    blocks[0];

  if (!running) {
    return null;
  }

  const lockedIds = await lockStudyBlockClocks({ blockId: running.id, tx, userId });
  const block = await tx.orm.public.StudySessionBlock.where({ id: running.id }).firstOrThrow();
  const now = new Date();
  await pauseOtherStudyBlocks({ blockId: block.id, lockedIds, now, tx });

  const timing = await resumeBlockTiming({ block, now, run, tx });

  await found(
    tx.orm.public.StudySessionBlock.where({ id: block.id }).updateAll({
      payload: {
        ...readBlockPayload(block),
        timing: { ...timing, activeAt: now.toISOString(), clock },
      },
    }),
  );

  return id;
}
