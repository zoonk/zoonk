import "server-only";
import { parseFeedbackMessageContext } from "@/data/feedback/_utils/feedback-message-context";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

const RECENT = 5;

/** What a person wrote to us and asked their buddy, newest first. */
export async function listUserMessages(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [feedback, questions] = await Promise.all([
    prisma.orm.public.Feedback.where({ userId })
      .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
      .limit(RECENT)
      .all(),
    prisma.orm.public.LessonQuestion.where((row) => row.thread.some({ userId }))
      .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
      .limit(RECENT)
      .select("createdAt", "id", "question")
      .all(),
  ]);

  return {
    feedback: feedback.map((row) => ({
      ...row,
      context: parseFeedbackMessageContext(row.context),
    })),
    questions,
  };
}
