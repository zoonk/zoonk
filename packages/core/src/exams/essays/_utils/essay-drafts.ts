import "server-only";
import { type Attempt, prisma } from "@zoonk/db";
import { type EssayDraft } from "../essay-contract";
import { writtenAnswerSchema } from "../writing-contract";
import { deliverWritingGrade } from "../writing-guide";

/** A saved written answer as a client reads it; null when the attempt isn't one. */
export function readEssayDraft(
  attempt: Pick<Attempt, "answer" | "answeredAt" | "id">,
): EssayDraft | null {
  const answer = writtenAnswerSchema.safeParse(attempt.answer).data;

  return answer
    ? {
        attemptId: attempt.id,
        grade: deliverWritingGrade(answer),
        submittedAt: attempt.answeredAt.toISOString(),
        text: answer.text,
        ...(answer.writingTask && { writingTask: answer.writingTask }),
      }
    : null;
}

export async function loadEssayDrafts({
  itemId,
  sessionId,
  userId,
}: {
  itemId: string;
  sessionId: string;
  userId: string;
}): Promise<EssayDraft[]> {
  const attempts = await prisma.attempt.findMany({
    orderBy: { answeredAt: "desc" },
    select: { answer: true, answeredAt: true, id: true },
    where: { itemId, studySessionId: sessionId, userId },
  });

  return attempts.flatMap((attempt) => readEssayDraft(attempt) ?? []);
}
