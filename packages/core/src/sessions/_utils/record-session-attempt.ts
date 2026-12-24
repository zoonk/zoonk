import {
  type Attempt,
  type TransactionClient,
  and,
  found,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import {
  countsOwnAnswersOnly,
  getSessionAttemptTarget,
} from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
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
  await queryRows(
    sql`
  SELECT id FROM study_session_blocks
  WHERE id = ${blockId}::uuid AND session_id = ${sessionId}::uuid FOR UPDATE
`,
    {},
    tx,
  );

  await queryRows(
    sql`
  SELECT id FROM study_sessions
  WHERE id = ${sessionId}::uuid AND user_id = ${userId}::uuid FOR NO KEY UPDATE
`,
    {},
    tx,
  );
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
    return tx.orm.public.Attempt.where(getSessionAttemptTarget(payload, input.itemId))
      .where({ fromLesson: false, studySessionId: input.studySessionId, userId: input.userId })
      .orderBy([(row) => row.answeredAt.desc(), (row) => row.id.desc()])
      .first();
  }

  const attemptId = payload.sayIt?.attemptId;

  return attemptId
    ? tx.orm.public.Attempt.where({ id: attemptId, userId: input.userId }).first()
    : null;
}

type SessionAttemptInput = LearnerAnswer & { studySessionId: string };

/** Whether the learner answered one of these questions in the day's record. */
async function hasAnsweredAny(
  tx: TransactionClient,
  { input, itemIds }: { input: SessionAttemptInput; itemIds: readonly string[] },
): Promise<boolean> {
  const answer = await tx.orm.public.Attempt.where({
    fromLesson: false,
    studySessionId: input.studySessionId,
    userId: input.userId,
  })
    .where((attempt) => attempt.itemId.in([...itemIds]))
    .select("id")
    .first();

  return answer !== null;
}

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
  const { data: result, error } = await safeAsync(() =>
    prisma.transaction(async (tx) => {
      await markLearnerChanged(tx, { planInputs: true, userId: input.userId });

      await lockSessionAnswerBlock({
        blockId,
        sessionId: input.studySessionId,
        tx,
        userId: input.userId,
      });

      const block = await tx.orm.public.StudySessionBlock.where((row) =>
        and(
          row.id.eq(blockId),
          row.session.some((session) => session.userId.eq(input.userId)),
          row.sessionId.eq(input.studySessionId),
        ),
      ).first();

      if (!block) {
        throw new SessionAnswerUnchangedError({ status: "notFound" });
      }

      const payload = readBlockPayload(block);

      if (!isBlockQuestion(payload, input)) {
        throw new SessionAnswerUnchangedError({ status: "invalidItem" });
      }

      if (
        payload.sayIt &&
        (input.itemId
          ? payload.sayIt.attemptId && payload.sayIt.replacesItemIds.includes(input.itemId)
          : await hasAnsweredAny(tx, { input, itemIds: payload.sayIt.replacesItemIds }))
      ) {
        throw new SessionAnswerUnchangedError({ status: "alreadyAnswered" });
      }

      const existing = await findSessionAttempt(tx, { input, payload });

      if (existing && block.kind !== "checkpoint") {
        throw new SessionAnswerUnchangedError({ status: "alreadyAnswered" });
      }

      if (existing) {
        const mistake = await tx.orm.public.Mistake.where(visibleMistakeWhere)
          .where({ attemptId: existing.id, userId: input.userId })
          .first();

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

      const answer =
        input.itemId && getSavedQuestionIds(payload).includes(input.itemId)
          ? { ...input, attemptId: input.itemId, itemId: null }
          : input;

      const { events, recorded } = await persistLearnerAnswer({ input: answer, transaction: tx });
      await withAnswer?.(tx, recorded.attempt);

      if ((block.kind === "checkpoint" || countsOwnAnswersOnly(payload)) && input.itemId) {
        await found(
          tx.orm.public.StudySessionBlock.where({ id: blockId }).updateAll({
            payload: {
              ...payload,
              checkpointAnswers: [
                ...payload.checkpointAnswers,
                { attemptId: recorded.attempt.id, itemId: input.itemId },
              ],
            },
          }),
        );
      }

      if (!input.itemId && payload.sayIt) {
        await found(
          tx.orm.public.StudySessionBlock.where({ id: blockId }).updateAll({
            payload: { ...payload, sayIt: { ...payload.sayIt, attemptId: recorded.attempt.id } },
          }),
        );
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
