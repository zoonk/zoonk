import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

export async function isMemoryEnabled(
  userId: string,
  client: TransactionClient = prisma,
): Promise<boolean> {
  const profile = await client.orm.public.UserLearningProfile.where({ userId })
    .select("memoryEnabled")
    .first();

  return profile?.memoryEnabled ?? true;
}
