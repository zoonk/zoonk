import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { HANDED_IN } from "./handed-in-mock";

export async function countFinishedMocksBefore({
  client = db,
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

  return client.$count(
    tables.mockExams,
    matching.mockExams({
      goalId,
      status: HANDED_IN,
      ...(createdAt && { createdAt: { lt: createdAt } }),
    }),
  );
}
