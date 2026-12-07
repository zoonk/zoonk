import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { isMapReview, readBlockPayload } from "../block-payload";
import { type StudyMapRef } from "../map-review-contract";
import { oweDaySettlement } from "../settle-owed-session-day";
import { getBlockElapsedMs, pauseOtherStudyBlocks } from "./block-timing";
import { recordSessionStart } from "./session-ledger";
import { type SessionSnapshot } from "./session-snapshot";
import { type StudySessionRow } from "./study-session-access";

async function openSession({
  now,
  session,
  snapshot,
  timeZone,
  tx,
}: {
  now: Date;
  session: StudySessionRow;
  snapshot: SessionSnapshot | null;
  timeZone: string;
  tx: TransactionClient;
}): Promise<boolean> {
  const opened = session.startedAt === null;
  const saved = session.startSnapshot;

  const startSnapshot = {
    ...(saved !== null && typeof saved === "object" && !Array.isArray(saved) ? saved : {}),
    ...snapshot,
  };

  await tx.studySession.update({
    data: {
      ...(opened && { startSnapshot, startedAt: now }),
      ...(session.summaryStopId && { stopSummaryVisitId: null, summaryStopId: null }),
      status: "active",
    },
    where: { id: session.id },
  });

  if (opened) {
    await recordSessionStart(tx, { now, session, timeZone });
  }

  return opened;
}

export async function startBlockClock({
  block,
  lockedIds,
  now,
  owe = oweFollowUps,
  reviewMaps,
  session,
  snapshot,
  timeZone,
  tx,
}: {
  block: StudySessionBlock;
  lockedIds: readonly string[];
  now: Date;
  owe?: typeof oweFollowUps;
  /** The latest maps for a map review that starts now; without them, it keeps the ones it was planned with. */
  reviewMaps?: StudyMapRef[] | null;
  session: StudySessionRow;
  snapshot: SessionSnapshot | null;
  timeZone: string;
  tx: TransactionClient;
}) {
  const { userId } = session;
  // Filling a checkpoint may have replaced its payload since the start read.
  const filled = await tx.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
  const payload = readBlockPayload(filled);
  const maps = freezeMaps({ block, now, payload, reviewMaps, session, timeZone });

  if (maps?.length === 0) {
    await tx.studySessionBlock.update({
      data: { completedAt: now, payload: { ...payload, maps }, status: "skipped" },
      where: { id: block.id },
    });

    await oweDaySettlement(tx, { block, rewardMissions: false, timeZone, userId });
    return { status: "blockFinished" as const };
  }

  const opened = await openSession({ now, session, snapshot, timeZone, tx });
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

  if (!isMapReview(payload)) {
    await owe({
      db: tx,
      followUps: [{ input: { sessionId: session.id }, kind: "prepareSession" }],
      userId,
    });
  }

  return { block: started, opened, session, status: "ready" as const };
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
  if (!payload.maps || block.status !== "pending") {
    return payload.maps;
  }

  if (getDateInTimeZone({ date: now, timeZone }).getTime() !== session.localDate.getTime()) {
    return [];
  }

  return reviewMaps ?? payload.maps;
}
