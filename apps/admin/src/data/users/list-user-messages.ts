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
    prisma.feedback.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: RECENT,
      where: { userId },
    }),
    prisma.lessonQuestion.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { createdAt: true, id: true, question: true },
      take: RECENT,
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
