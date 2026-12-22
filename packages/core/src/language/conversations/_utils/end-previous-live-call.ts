import { type LiveCallConnection, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { endLiveCall } from "../end-live-call";
import { type LiveCallRefusal } from "../live-call-contract";
import { getLiveCallProvider } from "./live-call-providers";

/** A call still starting has nobody to ask about yet; one whose app vanished cuts nobody off. */
async function wouldCutOff({
  liveModel,
  providerSessionId,
  state,
}: LiveCallConnection): Promise<boolean> {
  const { isOn } = getLiveCallProvider(liveModel);

  if (!isOn || state === "reserved") {
    return false;
  }

  if (!providerSessionId) {
    return true;
  }

  const { data, error } = await safeAsync(() => isOn(providerSessionId));

  if (error) {
    logWarning(
      "[live-calls] The provider didn't say whether an earlier call is on; it counts as on:",
      { error },
    );
  }

  return data ?? true;
}

/**
 * Ends what the learner's earlier calls left open. A call that dropped can stay held for most of a
 * minute with nobody on it, and the learner calls back within seconds, so one held call of the same
 * conversation doesn't stop them (`clearOpenConnection` counts them again under the lock).
 */
export async function endPreviousLiveCall({
  conversationId,
  takeover,
  userId,
}: {
  conversationId: string;
  takeover: boolean;
  userId: string;
}): Promise<LiveCallRefusal | null> {
  const open = await prisma.liveCallConnection.findMany({
    where: { state: { not: "ended" }, userId },
  });

  const refusals = await Promise.all(
    open.map(async (connection): Promise<LiveCallRefusal | null> => {
      const elsewhere = connection.conversationId !== conversationId;

      const refusal = {
        connectionId: connection.id,
        conversationId: connection.conversationId,
        status: "callInProgress" as const,
      };

      // Hanging up a call that's on would cut the learner off there, so they end it there first.
      if (elsewhere && !takeover && (await wouldCutOff(connection))) {
        return refusal;
      }

      const ended = await safeAsync(() =>
        endLiveCall({
          connectionId: connection.id,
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
