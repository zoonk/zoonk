import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { readBlockPayload } from "../block-payload";
import { type StudyMapRef } from "../map-review-contract";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { getBlockElapsedMs, pauseOtherStudyBlocks } from "./block-timing";
import { type StudySessionRow } from "./study-session-access";

export async function startBlockClock({
  block,
  lockedIds,
  now,
  reviewMaps,
  session,
  timeZone,
  tx,
}: {
  block: StudySessionBlock;
  lockedIds: readonly string[];
  now: Date;
  /** The latest maps for a map review that starts now; without them, it keeps the ones it was planned with. */
  reviewMaps?: StudyMapRef[] | null;
  session: StudySessionRow;
  timeZone: string;
  tx: TransactionClient;
}) {
  // Filling a checkpoint may have replaced its payload since the start read.
  const filled = await tx.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
  const payload = readBlockPayload(filled);
  const maps = freezeMaps({ block, now, payload, reviewMaps, session, timeZone });

  if (maps?.length === 0) {
    await tx.studySessionBlock.update({
      data: { completedAt: now, payload: { ...payload, maps }, status: "skipped" },
      where: { id: block.id },
    });

    await oweBlockCompletion(tx, {
      block,
      rewardMissions: false,
      timeZone,
      userId: session.userId,
    });

    return { status: "blockFinished" as const };
  }

  await pauseOtherStudyBlocks({ blockId: block.id, lockedIds, now, tx });

  const started = await tx.studySessionBlock.update({
    data: {
      payload: {
        ...payload,
        maps,
        timing: {
          ...payload.timing,
          activeAt: now.toISOString(),
          clock: null,
          elapsedMs: getBlockElapsedMs({ block: filled, now }),
        },
      },
      startedAt: filled.startedAt ?? now,
      status: "active",
    },
    select: { id: true, kind: true, lessonId: true, startedAt: true, status: true },
    where: { id: block.id },
  });

  return { block: started, status: "ready" as const };
}

function freezeMaps({
  block,
  now,
  payload,
  reviewMaps,
  session,
  timeZone,
}: {
  block: StudySessionBlock;
  now: Date;
  payload: ReturnType<typeof readBlockPayload>;
  reviewMaps?: StudyMapRef[] | null;
  session: StudySessionRow;
  timeZone: string;
}) {
  if (!payload.maps || block.startedAt !== null) {
    return payload.maps;
  }

  if (getDateInTimeZone({ date: now, timeZone }).getTime() !== session.localDate.getTime()) {
    return [];
  }

  return reviewMaps ?? payload.maps;
}
