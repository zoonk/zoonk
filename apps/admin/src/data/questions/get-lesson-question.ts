import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { readAnswerStatus } from "@zoonk/core/lesson-questions/answer-status";
import { db } from "@zoonk/db";
import { lessonQuestionReviewInclude } from "./_utils/lesson-question-review-include";

export async function getLessonQuestion(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const question = await db.query.lessonQuestions.findFirst({
    ...lessonQuestionReviewInclude,
    columns: { contextSnapshot: false },
    where: { id },
  });

  if (!question) {
    return null;
  }

  const status = readAnswerStatus({ now: new Date(), question });

  const dismissal =
    status === "failed"
      ? await db.query.aiFailureDismissals.findFirst({
          where: {
            run: String(question.generationRevision),
            targetId: question.id,
            workflow: "lessonQuestion",
          },
        })
      : null;

  return { ...question, failureDismissedAt: dismissal?.dismissedAt ?? null, status };
}
