import { type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getSessionAttemptTarget } from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import {
  type LearnerAnswer,
  type RecordedLearnerAnswer,
  persistLearnerAnswer,
  publishLearnerAnswer,
} from "../../learner/record-learner-answer";
import { visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { getBlockItemIds, readBlockPayload } from "../block-payload";

type SessionAttemptResult =
  | { created: boolean; recorded: RecordedLearnerAnswer; status: "ready" }
  | { status: "alreadyAnswered" | "blockNotActive" | "invalidItem" | "notFound" };

/** A replay or refusal rolls back the learner mark taken before the block locks. */
class SessionAnswerUnchangedError extends Error {
  readonly result: SessionAttemptResult;

  constructor(result: SessionAttemptResult) {
    super("The session answer did not change");
    this.name = "SessionAnswerUnchangedError";
    this.result = result;
  }
}

export async function lockSessionAnswerBlock({
  blockId,
  sessionId,
  tx,
  userId,
}: {
  blockId: string;
  sessionId: string;
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  await tx.$queryRaw`
  SELECT id FROM study_session_blocks
  WHERE id = ${blockId}::uuid AND session_id = ${sessionId}::uuid FOR UPDATE
`;

  await tx.$queryRaw`
  SELECT id FROM study_sessions
  WHERE id = ${sessionId}::uuid AND user_id = ${userId}::uuid FOR NO KEY UPDATE
`;
}

/** Atomically accepts one verdict per session question, serializing duplicate tabs; run models and effects outside its locks. */
export async function recordSessionAttempt({
  blockId,
  input,
}: {
  blockId: string;
  input: LearnerAnswer & { itemId: string; studySessionId: string };
}): Promise<SessionAttemptResult> {
  const { data: result, error } = await safeAsync(() =>
    prisma.$transaction(async (tx) => {
      await markLearnerChanged(tx, { planInputs: true, userId: input.userId });

      await lockSessionAnswerBlock({
        blockId,
        sessionId: input.studySessionId,
        tx,
        userId: input.userId,
      });

      const block = await tx.studySessionBlock.findFirst({
        where: { id: blockId, session: { userId: input.userId }, sessionId: input.studySessionId },
      });

      if (!block) {
        throw new SessionAnswerUnchangedError({ status: "notFound" });
      }

      const payload = readBlockPayload(block);

      if (payload.checkpoint?.mock || !getBlockItemIds(payload).includes(input.itemId)) {
        throw new SessionAnswerUnchangedError({ status: "invalidItem" });
      }

      const existing = await tx.attempt.findFirst({
        orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
        where: {
          fromLesson: false,
          ...getSessionAttemptTarget(payload, input.itemId),
          studySessionId: input.studySessionId,
          userId: input.userId,
        },
      });

      if (existing && block.kind !== "checkpoint") {
        throw new SessionAnswerUnchangedError({ status: "alreadyAnswered" });
      }

      if (existing) {
        const mistake = await tx.mistake.findFirst({
          where: { ...visibleMistakeWhere, attemptId: existing.id, userId: input.userId },
        });

        const recorded: RecordedLearnerAnswer = {
          attempt: existing,
          fixedMistakeIds: [],
          learnerSkill: null,
          mistake,
        };

        throw new SessionAnswerUnchangedError({ created: false, recorded, status: "ready" });
      }

      if (block.status !== "active") {
        throw new SessionAnswerUnchangedError({ status: "blockNotActive" });
      }

      const { events, recorded } = await persistLearnerAnswer({ input, transaction: tx });

      if (block.kind === "checkpoint") {
        await tx.studySessionBlock.update({
          data: {
            payload: {
              ...payload,
              checkpointAnswers: [
                ...payload.checkpointAnswers,
                { attemptId: recorded.attempt.id, itemId: input.itemId },
              ],
            },
          },
          where: { id: blockId },
        });
      }

      return { created: true, events, recorded, status: "ready" as const };
    }),
  );

  if (error instanceof SessionAnswerUnchangedError) {
    return error.result;
  }

  if (error) {
    throw error;
  }

  publishLearnerAnswer({ events: result.events, userId: input.userId });

  return result;
}
