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

  if (!question) {
    return null;
  }

  const status = readAnswerStatus({ now: new Date(), question });

  const dismissal =
    status === "failed"
      ? await prisma.aiFailureDismissal.findUnique({
          where: {
            workflow_targetId_run: {
              run: String(question.generationRevision),
              targetId: question.id,
              workflow: "lessonQuestion",
            },
          },
        })
      : null;

  return { ...question, failureDismissedAt: dismissal?.dismissedAt ?? null, status };
});
