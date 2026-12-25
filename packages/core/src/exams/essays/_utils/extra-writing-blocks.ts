import "server-only";
import { type Filter, jsonAt } from "@zoonk/db";

export function unfinishedExtraWritingWhere({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}) {
  return {
    // Inside AND, so a caller's own `RAW` adds to it instead of replacing it.
    AND: [{ RAW: (row) => jsonAt(row.payload, ["extra"]).eq(true) }],
    kind: "produce",
    session: { goalId, userId },
    status: "active",
  } satisfies Filter<"studySessionBlocks">;
}
