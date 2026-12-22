import { type LiveCallConnection } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import {
  LIVE_CALL_CONNECT_WINDOW_SECONDS,
  getLiveCallCostMicros,
} from "../../../entitlements/limits";

/** Google drops any connection within an hour; allow for its goodbye. */
const LONGEST_BILLED_SECONDS = 3720;

export function secondsBetween(from: Date, to: Date): number {
  return Math.max(0, Math.ceil((to.getTime() - from.getTime()) / MS_PER_SECOND));
}

function getCostSince(startedAt: Date, now: Date): number {
  return getLiveCallCostMicros(Math.min(LONGEST_BILLED_SECONDS, secondsBetween(startedAt, now)));
}

export function isWithinConnectWindow({
  connection,
  now,
}: {
  connection: Pick<LiveCallConnection, "createdAt">;
  now: Date;
}): boolean {
  return (
    now.getTime() <
    connection.createdAt.getTime() + LIVE_CALL_CONNECT_WINDOW_SECONDS * MS_PER_SECOND
  );
}

export function getCallExposureMicros({
  connection,
  now,
}: {
  connection: LiveCallConnection;
  now: Date;
}): number {
  if (connection.state === "ended") {
    return connection.costMicros;
  }

  if (connection.state === "reserved") {
    return isWithinConnectWindow({ connection, now }) ? connection.costMicros : 0;
  }

  if (!connection.startedAt) {
    return connection.costMicros;
  }

  return Math.max(connection.costMicros, getCostSince(connection.startedAt, now));
}

/** Admission, the app's countdown and the learner's charge all end the talk time here. */
export function getTalkEndsAt(
  connection: Pick<LiveCallConnection, "createdAt" | "heldSeconds">,
): number {
  return connection.createdAt.getTime() + connection.heldSeconds * MS_PER_SECOND;
}

/**
 * Google bills nothing before the app has its answer. The learner pays for the part of the live time
 * inside the talk window, never the wrap-up after it; the cost runs until Google says it's over.
 */
export function getEndingCharge({
  connection,
  liveUntil,
  now,
}: {
  connection: LiveCallConnection;
  liveUntil: Date;
  now: Date;
}): { costMicros: number; learnerSeconds: number } {
  const { startedAt } = connection;

  if (!startedAt) {
    return { costMicros: 0, learnerSeconds: 0 };
  }

  const talkUntil = new Date(Math.min(liveUntil.getTime(), getTalkEndsAt(connection)));

  return {
    costMicros: getCostSince(startedAt, now),
    learnerSeconds: secondsBetween(startedAt, talkUntil),
  };
}
