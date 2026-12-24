import "server-only";
import { type TransactionClient, countRows, prisma } from "@zoonk/db";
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

  return countRows(
    client.orm.public.MockExam.where(HANDED_IN)
      .where({ goalId })
      .with((query) => createdAt && query.where((mock) => mock.createdAt.lt(createdAt))),
  );
}
