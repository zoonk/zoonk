import { db, foundRow } from "@zoonk/db";
import { parseLessonQuestionContextSnapshot } from "../_utils/context-snapshot-schema";

export async function storedSnapshot(questionId: string) {
  const stored = foundRow(await db.query.lessonQuestions.findFirst({ where: { id: questionId } }));
  return parseLessonQuestionContextSnapshot(stored.contextSnapshot);
}
