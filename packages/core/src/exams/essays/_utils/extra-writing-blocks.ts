import "server-only";
import { type TransactionClient } from "@zoonk/db";

export function unfinishedExtraWritingWhere({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}) {
  return {
    payload: { equals: true, path: ["extra"] },
    kind: "produce",
    session: { goalId, userId },
    status: "active",
  } satisfies NonNullable<
    Parameters<TransactionClient["studySessionBlock"]["findMany"]>[0]
  >["where"];
}
