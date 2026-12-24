import "server-only";
import { type Filter, type TransactionClient, and, jsonAt, or, prisma } from "@zoonk/db";

/** Checked-answer turns stay hidden during hint-only reattempts to avoid revealing previous solutions. */
export const aboutCheckedAnswerWhere: Filter<"LessonQuestion"> = (question, tools) =>
  or(
    question.contextKind.eq("answer"),
    and(
      question.contextKind.eq("item"),
      jsonAt(tools, question.contextSnapshot, ["screen", "answer"]).isNotNull(),
    ),
  );

export async function findAboutCheckedAnswer({
  client = prisma,
  questionIds,
}: {
  client?: TransactionClient;
  questionIds: string[];
}): Promise<ReadonlySet<string>> {
  if (questionIds.length === 0) {
    return new Set();
  }

  const questions = await client.orm.public.LessonQuestion.where((row, tools) =>
    and(aboutCheckedAnswerWhere(row, tools), row.id.in(questionIds)),
  )
    .select("id")
    .all();

  return new Set(questions.map((question) => question.id));
}
