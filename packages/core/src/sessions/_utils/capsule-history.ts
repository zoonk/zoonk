import "server-only";
import { sql } from "@zoonk/db";
import { loadAnswerPerItem } from "../../learner/_utils/answer-per-item";

export function loadCapsuleHistory({
  itemIds,
  sessionId,
  userId,
}: {
  itemIds: readonly string[];
  sessionId: string;
  userId: string;
}) {
  return loadAnswerPerItem({
    columns: sql`answer, answered_at AS "answeredAt", is_correct AS "isCorrect", item_id AS "itemId"`,
    order: "last",
    reads: {
      answer: "pg/jsonb@1",
      answeredAt: "pg/timestamp-date@1",
      isCorrect: "pg/bool@1",
      itemId: "pg/text@1",
    },
    userId,
    where: sql`item_id = ANY(${[...itemIds]}::uuid[])
      AND (study_session_id IS NULL OR study_session_id <> ${sessionId}::uuid)`,
  });
}
