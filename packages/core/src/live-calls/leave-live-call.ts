import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { endLiveCall } from "./end-live-call";

/**
 * The app has already left the call, so nobody waits on the provider here: a call that isn't settled
 * yet is settled by the next one or its deadline. Trusted callers only: `userId` is the signed-in
 * person's.
 */
export async function leaveLiveCall({
  connectionId,
  ownerId,
  userId,
}: {
  connectionId: string;
  ownerId: string;
  userId: string;
}): Promise<{ status: "ended" | "notFound" }> {
  const connection = await prisma.liveCallConnection.findFirst({
    where: { conversationId: ownerId, id: connectionId, userId },
  });

  if (!connection) {
    return { status: "notFound" };
  }

  const ended = await safeAsync(() => endLiveCall({ connectionId, reason: "learner" }));

  if (ended.error) {
    logWarning("[live-calls] The provider didn't say whether a call someone left is over:", {
      connectionId,
      error: ended.error,
    });
  }

  return { status: "ended" };
}
