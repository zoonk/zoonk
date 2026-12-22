import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type TutorSubject } from "./tutor-subject";
import { getSubjectThreadColumn } from "./tutor-thread";

/** The thread a question goes into, made when the subject has none yet. */
export async function ensureTutorThread({
  subject,
  transaction,
  userId,
}: {
  subject: TutorSubject;
  transaction: TransactionClient;
  userId: string;
}) {
  const where = { ...getSubjectThreadColumn(subject), userId };

  const data = {
    ...where,
    ...(subject.kind === "plan" && { createdAt: new Date() }),
    kind: subject.kind,
  };

  const { count } = await transaction.lessonQuestionThread.createMany({
    data: [data],
    skipDuplicates: true,
  });

  // A delayed send must not recreate a conversation the learner deleted.
  if (count && subject.kind === "plan") {
    const retired = await transaction.tutorQuestionActivity.findFirst({
      select: { questionId: true },
      where: { conversationId: subject.conversationId },
    });

    if (retired) {
      return null;
    }
  }

  return transaction.lessonQuestionThread.findFirst({ where });
}
