import "server-only";
import { closeLiveCallSession } from "@zoonk/ai/tasks/language/live-call-session";
import { recordLiveConversationUsage } from "@zoonk/ai/tasks/language/live-conversation-usage";
import { type LiveCallConnection, type LiveCallEndReason, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { getEndingCharge } from "./_utils/live-call-money";
import { settleLiveCall } from "./_utils/settle-live-call";

/** `held`: an app is still connected, and only that app can end the call. */
export type EndLiveCallResult = { status: "ended" | "held" | "notFound" };

/**
 * An app that left says so, and its call was live until now. One that vanished pays up to the last
 * time it was known to be in use: a drop's callback stands in for that when nothing else did, and a
 * call nobody came back to is free.
 */
function getLiveUntil({
  connection: { lastActiveAt, startedAt },
  now,
  reason,
}: {
  connection: LiveCallConnection;
  now: Date;
  reason: LiveCallEndReason;
}): Date {
  if (reason === "learner" || reason === "completion") {
    return now;
  }

  return lastActiveAt ?? (reason === "reconnect" ? now : (startedAt ?? now));
}

async function settle({
  connection,
  reason,
}: {
  connection: LiveCallConnection;
  reason: LiveCallEndReason;
}): Promise<{ costMicros: number | null } | "moved"> {
  return prisma.$transaction(async (transaction) => {
    await lockUsageForViewer({ transaction, userId: connection.userId ?? connection.id });

    const current = await transaction.liveCallConnection.findUniqueOrThrow({
      where: { id: connection.id },
    });

    if (current.providerSessionId !== connection.providerSessionId) {
      return "moved";
    }

    const now = new Date();
    const liveUntil = getLiveUntil({ connection: current, now, reason });
    const charge = getEndingCharge({ connection: current, liveUntil, now });

    const settled = await settleLiveCall({
      connection: current,
      ...charge,
      endReason: reason,
      now,
      transaction,
    });

    return { costMicros: settled && current.startedAt ? charge.costMicros : null };
  });
}

/**
 * Trusted callers only: ownership of the connection must already be checked. Throws when Google
 * doesn't say how the call stands, and the call stays open: it's over only once Google says so.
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

  if (
    connection.providerSessionId &&
    (await closeLiveCallSession(connection.providerSessionId)) === "held"
  ) {
    await prisma.liveCallConnection.updateMany({
      data: { lastActiveAt: new Date() },
      where: { id: connection.id, state: "live" },
    });

    return { status: "held" };
  }

  const settled = await settle({ connection, reason });

  // Google was given the call meanwhile, so what it said before, or wasn't asked, no longer holds.
  if (settled === "moved") {
    return endLiveCall({ connectionId, reason });
  }

  const { costMicros } = settled;

  if (costMicros !== null) {
    await recordLiveConversationUsage({
      analytics: connection.userId
        ? { contentScope: "personal", distinctId: connection.userId }
        : undefined,
      costMicros,
      runId: connection.id,
    });
  }

  if (connection.userId) {
    revalidateCacheTags([getAllowanceCacheTag(connection.userId)]);
  }

  return { status: "ended" };
}
