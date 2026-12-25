import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { isWithinConnectWindow } from "./_utils/live-call-money";
import { getLiveCallProvider } from "./_utils/live-call-providers";
import { endLiveCall } from "./end-live-call";

const SECONDS_BETWEEN_CHECKS = 15;

export type WatchedLiveCall = {
  isOver: boolean;
  nextCheckAt: Date;
  /** The last time the provider said somebody was on it. */
  seenAt: Date | null;
};

/**
 * Ends a call nobody is on anymore. A phone that lost its signal tells us nothing, so its provider does.
 * Measured (24 Dec 2026): GPT-Live holds and bills a call whose browser vanished for 29 s more, and says nobody
 * is on 7 s later; Google holds one for 47 s, and being asked never disturbs a call. So whoever loses signal for
 * a few seconds keeps theirs. A check that fails says nothing, and the call goes on. Trusted callers only, as for
 * `endLiveCall`.
 */
export async function watchLiveCall({
  connectionId,
  seenAt,
}: {
  connectionId: string;
  seenAt: Date | null;
}): Promise<WatchedLiveCall> {
  const now = new Date();
  const nextCheckAt = new Date(now.getTime() + SECONDS_BETWEEN_CHECKS * MS_PER_SECOND);
  const connection = await prisma.liveCallConnection.findUnique({ where: { id: connectionId } });

  if (!connection || connection.state === "ended") {
    return { isOver: true, nextCheckAt, seenAt };
  }

  const { providerSessionId } = connection;
  const { isOn } = getLiveCallProvider(connection.liveModel);

  // Where only being on a call says whether somebody is, asking too soon would take the app's own place.
  const isJoining = isOn === null && isWithinConnectWindow({ connection, now });

  if (connection.state !== "live" || isJoining) {
    return { isOver: false, nextCheckAt, seenAt };
  }

  const { data: status, error } = await safeAsync(async () => {
    if (isOn && providerSessionId && (await isOn(providerSessionId))) {
      return "held";
    }

    const ended = await endLiveCall({ connectionId, reason: "deadline", watched: { seenAt } });
    return ended.status;
  });

  if (error) {
    logWarning("[live-calls] Nobody could say whether a call is still on, so it goes on:", {
      connectionId,
      error,
    });

    return { isOver: false, nextCheckAt, seenAt };
  }

  return status === "held"
    ? { isOver: false, nextCheckAt, seenAt: now }
    : { isOver: true, nextCheckAt, seenAt };
}
