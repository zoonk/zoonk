import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

export async function forgetExampleLines({
  client = prisma,
  userId,
}: {
  client?: TransactionClient;
  userId: string;
}): Promise<void> {
  await client.orm.public.StepExampleLine.where({ userId }).deleteAndCount();
}
