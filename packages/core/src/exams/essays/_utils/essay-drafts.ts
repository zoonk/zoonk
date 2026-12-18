import "server-only";
import { type Attempt, prisma } from "@zoonk/db";
import { type EssayDraft } from "../essay-contract";
import { type SavedWritingResult, writtenAnswerSchema } from "../writing-contract";
import { deliverWritingGrade } from "../writing-guide";

type SavedAnswer = Pick<Attempt, "answer" | "answeredAt" | "id">;

/** A saved written answer as a client reads it; null when the attempt isn't one. */
function readEssayDraft(
  attempt: SavedAnswer,
  previous: SavedWritingResult | null,
): EssayDraft | null {
  const answer = writtenAnswerSchema.safeParse(attempt.answer).data;

  return answer
    ? {
        attemptId: attempt.id,
        grade: deliverWritingGrade({ ...answer, previous }),
        submittedAt: attempt.answeredAt.toISOString(),
        text: answer.text,
        ...(answer.writingTask && { writingTask: answer.writingTask }),
      }
    : null;
}

function readGrade(attempt: Pick<Attempt, "answer"> | null | undefined): SavedWritingResult | null {
  return writtenAnswerSchema.safeParse(attempt?.answer).data?.grade ?? null;
}

/**
 * The grade of the answer to the same question saved just before this one in its session: what a
 * rewrite's progress is measured from. Null for a first answer and for a mock's.
 */
export async function findPreviousGrade(
  attempt: Pick<Attempt, "answeredAt" | "itemId" | "studySessionId" | "userId">,
): Promise<SavedWritingResult | null> {
  const { answeredAt, itemId, studySessionId, userId } = attempt;

  if (!studySessionId) {
    return null;
  }

  const previous = await prisma.attempt.findFirst({
    orderBy: { answeredAt: "desc" },
    select: { answer: true },
    where: { answeredAt: { lt: answeredAt }, itemId, studySessionId, userId },
  });

  return readGrade(previous);
}

/** One saved answer as a client reads it, its progress measured from the answer before it. */
export async function loadEssayDraft(attempt: Attempt): Promise<EssayDraft | null> {
  return readEssayDraft(attempt, await findPreviousGrade(attempt));
}

/** The block's answers, newest first, each with its progress since the one before it. */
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

  return attempts.flatMap(
    (attempt, index) => readEssayDraft(attempt, readGrade(attempts[index + 1])) ?? [],
  );
}
