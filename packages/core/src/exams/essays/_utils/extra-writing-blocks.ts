import "server-only";
import { type Filter, and, jsonAt } from "@zoonk/db";

export function unfinishedExtraWritingWhere({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Filter<"StudySessionBlock"> {
  return (block, tools) =>
    and(
      jsonAt(tools, block.payload, ["extra"]).eq(true),
      block.kind.eq("produce"),
      block.session.some({ goalId, userId }),
      block.status.eq("active"),
    );
}
