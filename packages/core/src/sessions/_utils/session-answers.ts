import "server-only";
import {
  type Attempt,
  type StudySessionBlock,
  type TransactionClient,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import {
  countsOwnAnswersOnly,
  restoreCheckpointAnswers,
} from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { writingTaskSchema } from "../../exams/essays/writing-contract";
import { classifyAnswers } from "../answer-material";
import { getBlockItemIds, readBlockPayload } from "../block-payload";
import { type ScoredAnswer } from "../brain-power";

type AnswerRow = Pick<
  Attempt,
  "answeredAt" | "durationMs" | "id" | "isCorrect" | "itemId" | "skillId" | "stepId"
>;

type WritingTask = ReturnType<typeof writingTaskSchema.parse>;

export type SessionAnswer = AnswerRow &
  ScoredAnswer & {
    earnedFlipUp?: boolean;
    isBlockAnswer: boolean;
    writingTask?: WritingTask | null;
  };

const SAVED_WRITING_ITEM = sql`CASE WHEN jsonb_typeof(answer -> 'writing') = 'object'
  THEN answer ->> 'itemId' END`;

const ANSWER_COLUMNS = sql`id, answered_at AS "answeredAt", duration_ms AS "durationMs",
  is_correct AS "isCorrect", COALESCE(${SAVED_WRITING_ITEM}, item_id::text) AS "itemId",
  skill_id AS "skillId", step_id AS "stepId"`;

const ANSWER_ROW = {
  answeredAt: "pg/timestamp-date@1",
  durationMs: "pg/int4@1",
  id: "pg/text@1",
  isCorrect: "pg/bool@1",
  itemId: { codecId: "pg/text@1", nullable: true },
  skillId: { codecId: "pg/text@1", nullable: true },
  stepId: { codecId: "pg/text@1", nullable: true },
} as const;

/** Capsule and drill questions are due today; they build Hyperdrive like new material. */
function getDueItemIds(blocks: readonly StudySessionBlock[]): Set<string> {
  return new Set(
    blocks.flatMap((block) => {
      const payload = readBlockPayload(block);

      return [
        ...payload.capsules.flatMap((capsule) => capsule.itemIds),
        ...payload.drills.flatMap((drill) => drill.itemIds),
      ];
    }),
  );
}

/** Includes lesson answers in order, classified as due, new, or previously answered correctly for Brain Power. */
export async function loadSessionAnswers({
  db = prisma,
  blocks,
  sessionId,
  userId,
}: {
  db?: TransactionClient;
  blocks: readonly StudySessionBlock[];
  sessionId: string;
  userId: string;
}): Promise<SessionAnswer[]> {
  const rows = await queryRows(
    sql`
    SELECT ${ANSWER_COLUMNS}, COALESCE(answer ->> 'earnedGlasses' = 'flipUp', false) AS "earnedFlipUp",
           NOT from_lesson AS "isBlockAnswer", answer -> 'writingTask' AS "writingTask",
           CASE WHEN ${SAVED_WRITING_ITEM} IS NOT NULL
             THEN answer #>> '{conditions,version}' END AS "writingVersion"
    FROM attempts
    WHERE study_session_id = ${sessionId}::uuid AND user_id = ${userId}::uuid
    ORDER BY answered_at ASC
  `,
    {
      ...ANSWER_ROW,
      earnedFlipUp: "pg/bool@1",
      isBlockAnswer: "pg/bool@1",
      writingTask: { codecId: "pg/jsonb@1", nullable: true },
      writingVersion: { codecId: "pg/text@1", nullable: true },
    },
    db,
  );

  const dueItemIds = getDueItemIds(blocks);

  const answers = rows.map(({ writingTask, writingVersion, ...answer }) => ({
    ...answer,
    itemId: dueItemIds.has(answer.id) ? answer.id : answer.itemId,
    ...(writingVersion === "firstDraft" && {
      writingTask: writingTaskSchema.safeParse(writingTask).data ?? null,
    }),
  }));

  const itemIds = rows.flatMap((answer) => answer.itemId ?? []);
  const stepIds = rows.flatMap((answer) => answer.stepId ?? []);
  const writingIds = rows.flatMap((answer) => (answer.writingVersion ? (answer.itemId ?? []) : []));

  const history =
    itemIds.length === 0 && stepIds.length === 0
      ? []
      : await queryRows(
          sql`
          SELECT ${ANSWER_COLUMNS} FROM attempts
          WHERE user_id = ${userId}::uuid AND is_correct
            AND (item_id = ANY(${itemIds}::uuid[]) OR step_id = ANY(${stepIds}::uuid[])
            ${writingIds.length > 0 ? sql`OR ${SAVED_WRITING_ITEM} = ANY(${writingIds}::text[])` : sql``})
        `,
          ANSWER_ROW,
          db,
        );

  return classifyAnswers({ answers, dueItemIds, history });
}

export function countOpenedCapsules({
  own,
  payload,
}: {
  own: readonly SessionAnswer[];
  payload: ReturnType<typeof readBlockPayload>;
}): number {
  const { sayIt } = payload;
  const said = sayIt && own.some(({ id }) => id === sayIt.attemptId) ? sayIt.replacesItemIds : [];

  return payload.capsules.filter(
    ({ itemIds }) =>
      own.some((answer) => answer.itemId && itemIds.includes(answer.itemId)) ||
      itemIds.some((itemId) => said.includes(itemId)),
  ).length;
}

export function getBlockAnswers({
  answers,
  block,
  recordedAttemptId,
}: {
  answers: readonly SessionAnswer[];
  block: StudySessionBlock;
  recordedAttemptId?: string;
}): SessionAnswer[] {
  const payload = readBlockPayload(block);
  const itemIds = new Set(getBlockItemIds(payload));

  const ids = new Set(payload.checkpointAnswers.map((answer) => answer.attemptId));

  const own = countsOwnAnswersOnly(payload)
    ? answers.filter((answer) => answer.id === recordedAttemptId || ids.has(answer.id))
    : answers;

  const sayItAttemptId = payload.sayIt?.attemptId;

  return restoreCheckpointAnswers({ answers: own, payload }).filter(
    (answer) =>
      answer.id === sayItAttemptId ||
      (answer.isBlockAnswer && answer.itemId !== null && itemIds.has(answer.itemId)),
  );
}
