import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { readAnswerStatus } from "@zoonk/core/lesson-questions/answer-status";
import { prisma } from "@zoonk/db";
import { reviewedQuestion, toReviewedQuestion } from "./_utils/question-review";

export async function getLessonQuestion(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const row = await prisma.orm.public.LessonQuestion.where({ id }).with(reviewedQuestion).first();

  if (!row) {
    return null;
  }

  const question = toReviewedQuestion(row);
  const status = readAnswerStatus({ now: new Date(), question });

  const dismissal =
    status === "failed"
      ? await prisma.orm.public.AiFailureDismissal.where({
          run: String(question.generationRevision),
          targetId: question.id,
          workflow: "lessonQuestion",
        }).first()
      : null;

  return { ...question, failureDismissedAt: dismissal?.dismissedAt ?? null, status };
}
