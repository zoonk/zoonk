import "server-only";
import { type LiveCallConnection, type LiveCallEndReason, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { getEndingCharge, secondsBetween } from "./_utils/live-call-money";
import { type LiveCallClosing } from "./_utils/live-call-provider";
import { getLiveCallProvider } from "./_utils/live-call-providers";
import { settleLiveCall } from "./_utils/settle-live-call";

/** `held`: an app is still connected, and only that app can end the call. */
export type EndLiveCallResult = { status: "ended" | "held" | "notFound" };

/**
 * An app that left says so, and its call was live until now, as was one the server hung up under it.
 * One that vanished pays up to the last time it was known to be in use: a drop's callback stands in
 * for that when nothing else did, and a call nobody came back to is free.
 */
function getLiveUntil({
  closing,
  connection: { lastActiveAt, startedAt },
  now,
  reason,
}: {
  closing: LiveCallClosing | null;
  connection: LiveCallConnection;
  now: Date;
  reason: LiveCallEndReason;
}): Date {
  if (closing === "hungUp" || reason === "learner" || reason === "completion") {
    return now;
  }

  const backAtOnce = reason === "reconnect" && closing !== "alreadyEnded";
  return lastActiveAt ?? (backAtOnce ? now : (startedAt ?? now));
}

async function settle({
  closing,
  connection,
  reason,
}: {
  closing: LiveCallClosing | null;
  connection: LiveCallConnection;
  reason: LiveCallEndReason;
}): Promise<{ costMicros: number; seconds: number } | "moved" | null> {
  return prisma.$transaction(async (transaction) => {
    await lockUsageForViewer({ transaction, userId: connection.userId ?? connection.id });

    const current = await transaction.liveCallConnection.findUniqueOrThrow({
      where: { id: connection.id },
    });

    if (
      current.providerSessionId !== connection.providerSessionId ||
      current.liveModel !== connection.liveModel
    ) {
      return "moved";
    }

    const now = new Date();
    const liveUntil = getLiveUntil({ closing, connection: current, now, reason });
    const charge = getEndingCharge({ connection: current, liveUntil, now });

    const settled = await settleLiveCall({
      connection: current,
      ...charge,
      endReason: reason,
      now,
      transaction,
    });

    return settled && current.startedAt
      ? { costMicros: charge.costMicros, seconds: secondsBetween(current.startedAt, now) }
      : null;
  });
}

/**
 * Trusted callers only: ownership of the connection must already be checked. Throws when the provider
 * doesn't say how the call stands, and the call stays open: it's over only once the provider says so.
 */
export async function endLiveCall({
  connectionId,
  reason,
}: {
  connectionId: string;
  reason: LiveCallEndReason;
}): Promise<EndLiveCallResult> {
  const connection = await prisma.liveCallConnection.findUnique({ where: { id: connectionId } });

  if (!connection) {
    return { status: "notFound" };
  }

  if (connection.state === "ended") {
    return { status: "ended" };
  }

  const provider = getLiveCallProvider(connection.liveModel);

  const closing = connection.providerSessionId
    ? await provider.close(connection.providerSessionId)
    : null;

  if (closing === "held") {
    await prisma.liveCallConnection.updateMany({
      data: { lastActiveAt: new Date() },
      where: { id: connection.id, state: "live" },
    });

    return { status: "held" };
  }

  const settled = await settle({ closing, connection, reason });

  // A provider was given the call meanwhile, so what was said before, or never asked, no longer holds.
  if (settled === "moved") {
    return endLiveCall({ connectionId, reason });
  }

  if (settled) {
    await provider.recordUsage({
      analytics: connection.userId
        ? { contentScope: "personal", distinctId: connection.userId }
        : undefined,
      ...settled,
      runId: connection.id,
    });
  }

  if (connection.userId) {
    revalidateCacheTags([getAllowanceCacheTag(connection.userId)]);
  }

  return { status: "ended" };
}
