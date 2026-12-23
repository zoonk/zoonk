import "server-only";
import { prisma } from "@zoonk/db";

/**
 * An app on the call just asked about it, which is when a call whose app then vanishes stops being
 * charged. False when this person isn't on that connection. The owner's check of an exchange starts
 * here.
 */
export async function markLiveCallActive({
  connectionId,
  ownerId,
  userId,
}: {
  connectionId: string;
  ownerId: string;
  userId: string;
}): Promise<boolean> {
  const { count } = await prisma.liveCallConnection.updateMany({
    data: { lastActiveAt: new Date() },
    where: { conversationId: ownerId, id: connectionId, state: "live", userId },
  });

  return count > 0;
}
