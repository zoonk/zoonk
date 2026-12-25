import "server-only";
import { type LiveCallConnection, type TransactionClient, db, matching, tables } from "@zoonk/db";

/**
 * An app on the call just asked about it, which is when a call whose app then vanishes stops being
 * charged. The owner's check of an exchange starts here, with the connection's id as we saved it: a
 * client can spell one id two ways. Null when this person isn't on that connection.
 */
export async function markLiveCallActive({
  client = db,
  connectionId,
  ownerId,
  userId,
}: {
  client?: TransactionClient;
  connectionId: string;
  ownerId: string;
  userId: string;
}): Promise<Pick<LiveCallConnection, "id"> | null> {
  const [connection] = await client
    .update(tables.liveCallConnections)
    .set({ lastActiveAt: new Date() })
    .where(
      matching.liveCallConnections({
        conversationId: ownerId,
        id: connectionId,
        state: "live",
        userId,
      }),
    )
    .returning({ id: tables.liveCallConnections.id });

  return connection ?? null;
}
