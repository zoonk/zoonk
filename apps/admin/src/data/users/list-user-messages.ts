import "server-only";
import { parseFeedbackMessageContext } from "@/data/feedback/_utils/feedback-message-context";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, desc } from "@zoonk/db";

const RECENT = 5;

/** What a person wrote to us and asked their buddy, newest first. */
export async function listUserMessages(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [feedback, questions] = await Promise.all([
    db.query.feedback.findMany({
      limit: RECENT,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { userId },
    }),
    db.query.lessonQuestions.findMany({
      columns: { createdAt: true, id: true, question: true },
      limit: RECENT,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { thread: { userId } },
    }),
  ]);

  return {
    feedback: feedback.map((row) => ({
      ...row,
      context: parseFeedbackMessageContext(row.context),
    })),
    questions,
  };
}
