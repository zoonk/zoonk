import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { readAnswerStatus } from "@zoonk/core/lesson-questions/answer-status";
import { prisma } from "@zoonk/db";
import { lessonQuestionReviewInclude } from "./_utils/lesson-question-review-include";

export const getLessonQuestion = cacheAdminData(async (id: string) => {
  const question = await prisma.lessonQuestion.findUnique({
    include: lessonQuestionReviewInclude,
    omit: { contextSnapshot: true },
    where: { id },
  });

  return question && { ...question, status: readAnswerStatus({ now: new Date(), question }) };
});
