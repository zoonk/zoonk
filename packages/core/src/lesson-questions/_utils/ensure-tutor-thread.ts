import "server-only";
import { type Filter, type TransactionClient, tables } from "@zoonk/db";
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
  const where = {
    ...getSubjectThreadColumn(subject),
    userId,
  } satisfies Filter<"lessonQuestionThreads">;

  const data = {
    ...where,
    ...(subject.kind === "plan" && { createdAt: new Date() }),
    kind: subject.kind,
  };

  const count =
    (await transaction.insert(tables.lessonQuestionThreads).values([data]).onConflictDoNothing())
      .rowCount ?? 0;

  // A delayed send must not recreate a conversation the learner deleted.
  if (count && subject.kind === "plan") {
    const retired = await transaction.query.tutorQuestionActivities.findFirst({
      columns: { questionId: true },
      where: { conversationId: subject.conversationId },
    });

    if (retired) {
      return null;
    }
  }

  return transaction.query.lessonQuestionThreads.findFirst({ where }).then((row) => row ?? null);
}
