import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

export async function countFinishedMocksBefore({
  client = prisma,
  createdAt,
  goalId,
}: {
  client?: TransactionClient;
  createdAt?: Date;
  goalId: string | null;
}): Promise<number> {
  if (!goalId) {
    return 0;
  }

  return client.mockExam.count({
    where: { goalId, status: "finished", ...(createdAt && { createdAt: { lt: createdAt } }) },
  });
}
