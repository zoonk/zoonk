import "server-only";
import { type Attempt, and, prisma } from "@zoonk/db";
import { type z } from "zod";
import { type EssayDraft } from "../essay-contract";
import { type SavedWritingResult, writtenAnswerSchema } from "../writing-contract";
import { deliverWritingGrade } from "../writing-guide";

type SavedAnswer = Pick<Attempt, "answeredAt" | "id">;
type WrittenAnswer = z.output<typeof writtenAnswerSchema>;

/** A saved written answer as a client reads it. */
function toEssayDraft(
  attempt: SavedAnswer,
  answer: WrittenAnswer,
  previous: SavedWritingResult | null,
): EssayDraft {
  return {
    attemptId: attempt.id,
    grade: deliverWritingGrade({ ...answer, previous }),
    submittedAt: attempt.answeredAt.toISOString(),
    text: answer.text,
    ...(answer.writingTask && { writingTask: answer.writingTask }),
  };
}

/**
 * The grade of the answer to the same question saved just before this one in its session: what a
 * rewrite's progress is measured from. Null for a first answer and for a mock's, which have none.
 */
export async function findPreviousGrade({
  answeredAt,
  itemId,
  studySessionId,
  userId,
  version,
}: Pick<Attempt, "answeredAt" | "itemId" | "studySessionId" | "userId"> & {
  version: WrittenAnswer["conditions"]["version"];
}): Promise<SavedWritingResult | null> {
  if (!studySessionId || version !== "rewrite") {
    return null;
  }

  const previous = await prisma.orm.public.Attempt.where((row) =>
    and(
      row.answeredAt.lt(answeredAt),
      row.itemId.eq(itemId),
      row.studySessionId.eq(studySessionId),
      row.userId.eq(userId),
    ),
  )
    .orderBy((row) => row.answeredAt.desc())
    .select("answer")
    .first();

  return writtenAnswerSchema.safeParse(previous?.answer).data?.grade ?? null;
}

/** One saved answer as a client reads it, its progress measured from the answer before it. */
export async function loadEssayDraft(attempt: Attempt): Promise<EssayDraft | null> {
  const answer = writtenAnswerSchema.safeParse(attempt.answer).data;

  if (!answer) {
    return null;
  }

  const previous = await findPreviousGrade({ ...attempt, version: answer.conditions.version });
  return toEssayDraft(attempt, answer, previous);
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
  const attempts = await prisma.orm.public.Attempt.where({
    itemId,
    studySessionId: sessionId,
    userId,
  })
    .orderBy((row) => row.answeredAt.desc())
    .select("answer", "answeredAt", "id")
    .all();

  const answers = attempts.map((attempt) => writtenAnswerSchema.safeParse(attempt.answer).data);

  return attempts.flatMap((attempt, index) => {
    const answer = answers[index];
    return answer ? [toEssayDraft(attempt, answer, answers[index + 1]?.grade ?? null)] : [];
  });
}
