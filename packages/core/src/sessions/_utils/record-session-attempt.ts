import { type Attempt, type TransactionClient, desc, eq, foundRow, sql, tables } from "@zoonk/db";
import {
  countsOwnAnswersOnly,
  getSessionAttemptTarget,
} from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import {
  type LearnerAnswer,
  type RecordedLearnerAnswer,
  persistLearnerAnswer,
  publishLearnerAnswer,
} from "../../learner/record-learner-answer";
import { visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import {
  type BlockPayload,
  getBlockItemIds,
  getSavedQuestionIds,
  readBlockPayload,
  readSayItLesson,
} from "../block-payload";

type SessionAttemptResult =
  | { created: boolean; recorded: RecordedLearnerAnswer; status: "ready" }
  | { status: "alreadyAnswered" | "blockNotActive" | "invalidItem" | "notFound" };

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
  await tx.execute(sql`
  SELECT id FROM study_session_blocks
  WHERE id = ${blockId}::uuid AND session_id = ${sessionId}::uuid FOR UPDATE
`);

  await tx.execute(sql`
  SELECT id FROM study_sessions
  WHERE id = ${sessionId}::uuid AND user_id = ${userId}::uuid FOR NO KEY UPDATE
`);
}

function isBlockQuestion(payload: BlockPayload, input: SessionAttemptInput): boolean {
  if (payload.checkpoint?.mock) {
    return false;
  }

  if (input.itemId) {
    return getBlockItemIds(payload).includes(input.itemId);
  }

  return Boolean(payload.sayIt && readSayItLesson(payload.sayIt).step.id === input.stepId);
}

async function findSessionAttempt(
  tx: TransactionClient,
  { input, payload }: { input: SessionAttemptInput; payload: BlockPayload },
) {
  if (input.itemId) {
    return tx.query.attempts.findFirst({
      orderBy: (row) => [desc(row.answeredAt), desc(row.id)],
      where: {
        fromLesson: false,
        ...getSessionAttemptTarget(payload, input.itemId),
        studySessionId: input.studySessionId,
        userId: input.userId,
      },
    });
  }

  const attemptId = payload.sayIt?.attemptId;

  return attemptId
    ? tx.query.attempts.findFirst({ where: { id: attemptId, userId: input.userId } })
    : undefined;
}

type SessionAttemptInput = LearnerAnswer & { studySessionId: string };

/** Atomically accepts one verdict per session question, serializing duplicate tabs; run models and effects outside its locks. */
export async function recordSessionAttempt({
  blockId,
  input,
  withAnswer,
}: {
  blockId: string;
  input: SessionAttemptInput;
  /** Writes that belong with a new answer, in its transaction. */
  withAnswer?: (tx: TransactionClient, attempt: Attempt) => Promise<void>;
}): Promise<SessionAttemptResult> {
  const result = await writeLearnerChange(
    { planInputs: true, userId: input.userId },
    async (tx) => {
      await lockSessionAnswerBlock({
        blockId,
        sessionId: input.studySessionId,
        tx,
        userId: input.userId,
      });

      const block = await tx.query.studySessionBlocks.findFirst({
        where: { id: blockId, session: { userId: input.userId }, sessionId: input.studySessionId },
      });

      if (!block) {
        return unchanged<SessionAttemptResult>({ status: "notFound" });
      }

      const payload = readBlockPayload(block);

      if (!isBlockQuestion(payload, input)) {
        return unchanged<SessionAttemptResult>({ status: "invalidItem" });
      }

      if (
        payload.sayIt &&
        (input.itemId
          ? payload.sayIt.attemptId && payload.sayIt.replacesItemIds.includes(input.itemId)
          : await tx.query.attempts.findFirst({
              where: {
                fromLesson: false,
                itemId: { in: [...payload.sayIt.replacesItemIds] },
                studySessionId: input.studySessionId,
                userId: input.userId,
              },
            }))
      ) {
        return unchanged<SessionAttemptResult>({ status: "alreadyAnswered" });
      }

      const existing = await findSessionAttempt(tx, { input, payload });

      if (existing && block.kind !== "checkpoint") {
        return unchanged<SessionAttemptResult>({ status: "alreadyAnswered" });
      }

      if (existing) {
        const mistake = await tx.query.mistakes.findFirst({
          where: { ...visibleMistakeWhere, attemptId: existing.id, userId: input.userId },
        });

        const recorded: RecordedLearnerAnswer = {
          attempt: existing,
          fixedMistakeIds: [],
          learnerSkill: null,
          mistake: mistake ?? null,
        };

        return unchanged<SessionAttemptResult>({ created: false, recorded, status: "ready" });
      }

      if (block.status !== "active") {
        return unchanged<SessionAttemptResult>({ status: "blockNotActive" });
      }

      const answer =
        input.itemId && getSavedQuestionIds(payload).includes(input.itemId)
          ? { ...input, attemptId: input.itemId, itemId: null }
          : input;

      const { events, recorded } = await persistLearnerAnswer({ input: answer, transaction: tx });
      await withAnswer?.(tx, recorded.attempt);

      if ((block.kind === "checkpoint" || countsOwnAnswersOnly(payload)) && input.itemId) {
        foundRow(
          await tx
            .update(tables.studySessionBlocks)
            .set({
              payload: {
                ...payload,
                checkpointAnswers: [
                  ...payload.checkpointAnswers,
                  { attemptId: recorded.attempt.id, itemId: input.itemId },
                ],
              },
            })
            .where(eq(tables.studySessionBlocks.id, blockId))
            .returning({ id: tables.studySessionBlocks.id }),
        );
      }

      if (!input.itemId && payload.sayIt) {
        foundRow(
          await tx
            .update(tables.studySessionBlocks)
            .set({
              payload: { ...payload, sayIt: { ...payload.sayIt, attemptId: recorded.attempt.id } },
            })
            .where(eq(tables.studySessionBlocks.id, blockId))
            .returning({ id: tables.studySessionBlocks.id }),
        );
      }

      return { created: true, events, recorded, status: "ready" as const };
    },
  );

  if ("events" in result) {
    publishLearnerAnswer({ events: result.events, userId: input.userId });
  }

  return result;
}
