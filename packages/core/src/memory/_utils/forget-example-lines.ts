import "server-only";
import { type TransactionClient, db, eq, tables } from "@zoonk/db";

export async function forgetExampleLines({
  client = db,
  userId,
}: {
  client?: TransactionClient;
  userId: string;
}): Promise<void> {
  await client.delete(tables.stepExampleLines).where(eq(tables.stepExampleLines.userId, userId));
}
