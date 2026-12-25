import "server-only";
import { type TransactionClient, db } from "@zoonk/db";

export async function isMemoryEnabled(
  userId: string,
  client: TransactionClient = db,
): Promise<boolean> {
  const profile = await client.query.userLearningProfiles.findFirst({
    columns: { memoryEnabled: true },
    where: { userId },
  });

  return profile?.memoryEnabled ?? true;
}
