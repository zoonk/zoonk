import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { endLiveCall } from "../end-live-call";
import { type LiveCallRefusal } from "../live-call-contract";

/**
 * Ends what the learner's earlier calls left open. A call that dropped can stay held for most of a
 * minute with nobody on it, and the learner calls back within seconds, so one held call of the same
 * conversation doesn't stop them (`clearOpenConnection` counts them again under the lock).
 */
export async function endPreviousLiveCall({
  conversationId,
  userId,
}: {
  conversationId: string;
  userId: string;
}): Promise<LiveCallRefusal | null> {
  const open = await prisma.liveCallConnection.findMany({
    where: { state: { not: "ended" }, userId },
  });

  const refusals = await Promise.all(
    open.map(async (connection): Promise<LiveCallRefusal | null> => {
      const ended = await safeAsync(() =>
        endLiveCall({ connectionId: connection.id, reason: "reconnect" }),
      );

      if (ended.error) {
        logWarning("[live-calls] Google didn't say how a learner's earlier call stands:", {
          connectionId: connection.id,
          error: ended.error,
        });

        return { status: "previousConnectionClosing" };
      }

      return ended.data.status === "held" && connection.conversationId !== conversationId
        ? { conversationId: connection.conversationId, status: "callInProgress" }
        : null;
    }),
  );

  return refusals.find((refusal) => refusal !== null) ?? null;
}
