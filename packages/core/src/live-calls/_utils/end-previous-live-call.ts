import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { endLiveCall } from "../end-live-call";
import { type LiveCallRefusal } from "../live-call-contract";
import { getConnectionPurpose } from "./connection-purpose";

/**
 * Ends what the learner's earlier calls left open. A call that dropped can stay held for most of a
 * minute with nobody on it, and the learner calls back within seconds, so one held call of the same
 * owner doesn't stop them (`clearOpenConnection` counts them again under the lock).
 */
export async function endPreviousLiveCall({
  ownerId,
  takeover,
  userId,
}: {
  ownerId: string;
  takeover: boolean;
  userId: string;
}): Promise<LiveCallRefusal | null> {
  const open = await prisma.liveCallConnection.findMany({
    where: { state: { not: "ended" }, userId },
  });

  const refusals = await Promise.all(
    open.map(async (connection): Promise<LiveCallRefusal | null> => {
      const elsewhere = connection.conversationId !== ownerId;

      const refusal = {
        connectionId: connection.id,
        owner: { id: connection.conversationId, purpose: getConnectionPurpose(connection) },
        status: "callInProgress" as const,
      };

      const ended = await safeAsync(() =>
        endLiveCall({
          connectionId: connection.id,
          // Someone on a call elsewhere ends it there first.
          cutsOff: !elsewhere || takeover,
          reason: elsewhere && takeover ? "takeover" : "reconnect",
        }),
      );

      if (ended.error) {
        logWarning("[live-calls] The provider didn't say how a learner's earlier call stands:", {
          connectionId: connection.id,
          error: ended.error,
        });

        return { status: "previousConnectionClosing" };
      }

      return ended.data.status === "held" && elsewhere ? refusal : null;
    }),
  );

  return refusals.find((refusal) => refusal !== null) ?? null;
}
