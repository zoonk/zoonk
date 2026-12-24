import "server-only";
import { and, jsonAt, or, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readBlockPayload } from "../../sessions/block-payload";
import { getLearnerSession } from "../../users/get-session";
import { readEssayContent } from "./_utils/essay-content";
import { findPreviousGrade } from "./_utils/essay-drafts";
import { getWritingAttemptId } from "./_utils/writing-attempt-id";
import { writingAttemptSchema } from "./essay-contract";
import { getWritingAdmissionId } from "./writing-admission";
import { readWritingPrompt, writtenAnswerSchema } from "./writing-contract";
import { deliverWritingGrade } from "./writing-guide";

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

  const block = await prisma.orm.public.StudySessionBlock.where((row, tools) =>
    and(
      row.kind.eq("produce"),
      jsonAt(tools, row.payload, ["itemIds", "0"]).eq(itemId),
      row.session.some((sessionRow) => sessionRow.userId.eq(userId)),
      row.sessionId.eq(sessionId),
      row.status.neq("skipped"),
    ),
  ).first();

  const current = block && readBlockPayload(block).writing?.admissionId;

  if (!block || !current) {
    return null;
  }

  if (current === admissionId) {
    return block.id;
  }

  if (current !== getWritingAdmissionId({ blockId: block.id, previousAttemptId: attemptId })) {
    return null;
  }

  const rewritten = await prisma.orm.public.Attempt.where({
    id: getWritingAttemptId({ admissionId: current, itemId }),
    userId,
  })
    .select("id")
    .first();

  return rewritten ? null : block.id;
}

export async function getWritingAttempt(attemptId: string) {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" } as const;
  }

  const userId = session.user.id;

  const organizationId = session.site?.organizationId;

  const attempt = isUuid(attemptId)
    ? await prisma.orm.public.Attempt.where({ id: attemptId, userId })
        .with(
          (query) =>
            organizationId &&
            query.where((row) =>
              or(
                row.studySession.some((day) => day.goal.some({ organizationId })),
                row.mockExam.some((mock) => mock.goal.some({ organizationId })),
              ),
            ),
        )
        .select("answer", "answeredAt", "studySessionId")
        .include("mockExam", (mockExam) => mockExam.select("goalId"))
        .include("studySession", (studySession) => studySession.select("goalId"))
        .first()
    : null;

  if (!attempt) {
    return { status: "notFound" } as const;
  }

  const answer = writtenAnswerSchema.safeParse(attempt.answer).data;

  if (!answer) {
    return { status: "notFound" } as const;
  }

  const { itemId } = answer;
  const { admissionId } = answer.conditions;

  const [item, blockId, previous] = await Promise.all([
    answer.mockPrompt ? null : prisma.orm.public.Item.where({ id: itemId }).first(),
    findRewriteBlock({ admissionId, attemptId, itemId, sessionId: attempt.studySessionId, userId }),
    findPreviousGrade({ ...attempt, itemId, userId, version: answer.conditions.version }),
  ]);

  const asked = answer.mockPrompt ?? readEssayContent(item);

  const result = writingAttemptSchema.parse({
    admissionId,
    attemptId,
    ...(blockId && { blockId }),
    context: asked?.context ?? null,
    goalId: attempt.mockExam?.goalId ?? attempt.studySession?.goalId ?? null,
    grade: deliverWritingGrade({ ...answer, previous }),
    itemId,
    question: asked?.question ?? null,
    submittedAt: attempt.answeredAt.toISOString(),
    text: answer.text,
    writing: readWritingPrompt(answer.writing),
    ...(answer.writingTask && { writingTask: answer.writingTask }),
  });

  return { attempt: result, status: "ready" } as const;
}
