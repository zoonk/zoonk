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
    // Inside AND, so a caller's own payload filter adds to it instead of replacing it.
    AND: [{ payload: { equals: true, path: ["extra"] } }],
    kind: "produce",
    session: { goalId, userId },
    status: "active",
  } satisfies NonNullable<
    Parameters<TransactionClient["studySessionBlock"]["findMany"]>[0]
  >["where"];
}
