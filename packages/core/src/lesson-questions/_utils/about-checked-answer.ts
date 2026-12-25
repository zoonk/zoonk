import "server-only";
import { type Filter, type TransactionClient, db, jsonAt } from "@zoonk/db";

/** Checked-answer turns stay hidden during hint-only reattempts to avoid revealing previous solutions. */
export const aboutCheckedAnswerWhere = {
  OR: [
    { contextKind: "answer" },
    {
      RAW: (row) => jsonAt(row.contextSnapshot, ["screen", "answer"]).isNotNull(),
      contextKind: "item",
    },
  ],
} satisfies Filter<"lessonQuestions">;

export async function findAboutCheckedAnswer({
  client = db,
  questionIds,
}: {
  client?: TransactionClient;
  questionIds: string[];
}): Promise<ReadonlySet<string>> {
  if (questionIds.length === 0) {
    return new Set();
  }

  const questions = await client.query.lessonQuestions.findMany({
    columns: { id: true },
    where: { AND: [aboutCheckedAnswerWhere], id: { in: [...questionIds] } },
  });

  return new Set(questions.map((question) => question.id));
}
