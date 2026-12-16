import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readBlockPayload } from "../../sessions/block-payload";
import { getSession } from "../../users/get-session";
import { readEssayContent } from "./_utils/essay-content";
import { getWritingAttemptId } from "./_utils/writing-attempt-id";
import { writingAttemptSchema } from "./essay-contract";
import { getWritingAdmissionId } from "./writing-admission";
import { readWritingPrompt, writtenAnswerSchema } from "./writing-contract";

/**
 * The block whose latest graded answer this is, so a rewrite can start from it: the block still
 * holds this answer's admission, or the one of its rewrite that isn't graded yet.
 */
async function findRewriteBlock({
  admissionId,
  attemptId,
  itemId,
  sessionId,
  userId,
}: {
  admissionId: string;
  attemptId: string;
  itemId: string;
  sessionId: string | null;
  userId: string;
}): Promise<string | null> {
  if (!sessionId) {
    return null;
  }

  const blocks = await prisma.studySessionBlock.findMany({
    where: { kind: "produce", session: { userId }, sessionId, status: { not: "skipped" } },
  });

  const block = blocks.find((candidate) => {
    const { itemIds, writing } = readBlockPayload(candidate);

    return (
      itemIds[0] === itemId &&
      (writing?.admissionId === admissionId ||
        writing?.admissionId ===
          getWritingAdmissionId({ blockId: candidate.id, previousAttemptId: attemptId }))
    );
  });

  const current = block && readBlockPayload(block).writing?.admissionId;

  if (!block || !current || current === admissionId) {
    return block?.id ?? null;
  }

  const rewritten = await prisma.attempt.findFirst({
    select: { id: true },
    where: { id: getWritingAttemptId({ admissionId: current, itemId }), userId },
  });

  return rewritten ? null : block.id;
}

export async function getWritingAttempt(attemptId: string) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" } as const;
  }

  const userId = session.user.id;

  const attempt = isUuid(attemptId)
    ? await prisma.attempt.findFirst({
        select: {
          answer: true,
          answeredAt: true,
          mockExam: { select: { goalId: true } },
          studySession: { select: { goalId: true } },
          studySessionId: true,
        },
        where: { id: attemptId, userId },
      })
    : null;

  if (!attempt) {
    return { status: "notFound" } as const;
  }

  const answer = writtenAnswerSchema.safeParse(attempt.answer).data;

  if (!answer) {
    return { status: "notFound" } as const;
  }

  const { itemId } = answer;

  const [item, blockId] = await Promise.all([
    answer.mockPrompt ? null : prisma.item.findUnique({ where: { id: itemId } }),
    findRewriteBlock({
      admissionId: answer.conditions.admissionId,
      attemptId,
      itemId,
      sessionId: attempt.studySessionId,
      userId,
    }),
  ]);

  const asked = answer.mockPrompt ?? readEssayContent(item);

  const result = writingAttemptSchema.parse({
    attemptId,
    ...(blockId && { blockId }),
    context: asked?.context ?? null,
    grade: answer.grade,
    itemId,
    question: asked?.question ?? null,
    submittedAt: attempt.answeredAt.toISOString(),
    text: answer.text,
    writing: readWritingPrompt(answer.writing),
    ...(answer.writingTask && { writingTask: answer.writingTask }),
  });

  const goalId = attempt.mockExam?.goalId ?? attempt.studySession?.goalId ?? null;

  return { attempt: result, goalId, status: "ready" } as const;
}
