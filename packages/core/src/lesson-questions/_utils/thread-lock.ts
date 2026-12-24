import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";

export async function lockLessonQuestionThread({
  threadId,
  transaction,
}: {
  threadId: string;
  transaction: TransactionClient;
}) {
  await queryRows(
    sql`
    SELECT "id"
    FROM "lesson_question_threads"
    WHERE "id" = ${threadId}::uuid
    FOR UPDATE
  `,
    {},
    transaction,
  );
}
