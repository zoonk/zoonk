import { type LiveCallConnection } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { LIVE_CALL_CONNECT_WINDOW_SECONDS } from "../live-call-limits";
import { getConnectionPurpose } from "./connection-purpose";
import { getLiveCallProvider } from "./live-call-providers";
import { secondsBetween } from "./seconds-between";

/** Google drops any connection within an hour; allow for its goodbye. GPT-Live's calls are hung up well before. */
const LONGEST_BILLED_SECONDS = 3720;

function getCostSince({
  connection,
  startedAt,
  until,
}: {
  connection: Pick<LiveCallConnection, "liveModel" | "purpose">;
  startedAt: Date;
  until: Date;
}): number {
  return getLiveCallProvider(connection.liveModel).getCostMicros(
    Math.min(LONGEST_BILLED_SECONDS, secondsBetween(startedAt, until)),
    getConnectionPurpose(connection),
  );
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

  return Math.max(
    connection.costMicros,
    getCostSince({ connection, startedAt: connection.startedAt, until: now }),
  );
}

/** Admission, the app's countdown and the learner's charge all end the talk time here. */
export function getTalkEndsAt(
  connection: Pick<LiveCallConnection, "createdAt" | "heldSeconds">,
): number {
  return connection.createdAt.getTime() + connection.heldSeconds * MS_PER_SECOND;
}

export function connectedTalkSeconds(connections: LiveCallConnection[], now: Date) {
  return connections.reduce((total, connection) => {
    const { startedAt, endedAt, providerSessionId } = connection;

    if (!startedAt || !providerSessionId) {
      return total;
    }

    const until = new Date(Math.min((endedAt ?? now).getTime(), getTalkEndsAt(connection)));
    return total + Math.min(connection.heldSeconds, secondsBetween(startedAt, until));
  }, 0);
}

/**
 * `startedAt` is when the provider's bill starts, and a call without a session cost its learner
 * nothing. The learner pays for the part of the live time inside the talk window, never the wrap-up
 * after it; the cost runs until `billedUntil`, when the provider's bill stopped as far as we know.
 */
export function getEndingCharge({
  billedUntil,
  connection,
  liveUntil,
}: {
  billedUntil: Date;
  connection: LiveCallConnection;
  liveUntil: Date;
}): { costMicros: number; learnerSeconds: number } {
  const { startedAt } = connection;

  if (!startedAt) {
    return { costMicros: 0, learnerSeconds: 0 };
  }

  const talkUntil = new Date(Math.min(liveUntil.getTime(), getTalkEndsAt(connection)));

  return {
    costMicros: getCostSince({ connection, startedAt, until: billedUntil }),
    learnerSeconds: connection.providerSessionId ? secondsBetween(startedAt, talkUntil) : 0,
  };
}
