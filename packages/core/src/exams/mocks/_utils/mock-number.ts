import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { HANDED_IN } from "./handed-in-mock";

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
    where: { goalId, status: HANDED_IN, ...(createdAt && { createdAt: { lt: createdAt } }) },
  });
}
