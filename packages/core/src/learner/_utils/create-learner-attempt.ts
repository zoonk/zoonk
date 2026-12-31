import { randomUUIDv7 } from "node:crypto";
import {
  type Attempt,
  type AttemptEvidence,
  type BuddyGlasses,
  type Mistake,
  type MistakeCause,
  type TransactionClient,
  db,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { BROUGHT_BACK_BY } from "../../mistakes/practice-answer";
import { type LearnerAnswer } from "../record-learner-answer";
import { getLearnerLocalTime } from "./local-time";

/** Callers must resolve merged skills before supplying the answer. */
function toAttemptData({
  answeredAt,
  id = randomUUIDv7(),
  input,
}: {
  answeredAt: Date;
  id?: string;
  input: LearnerAnswer;
}): Omit<Attempt, "answer" | "cause" | "evidence"> & {
  answer: JsonObject;
  evidence: AttemptEvidence | null;
} {
  const answer = Object.fromEntries(
    Object.entries(input.answer).filter(([key]) => key !== "earnedGlasses"),
  );

  return {
    answer,
    answeredAt,
    durationMs: input.graded.durationMs,
    evidence: input.evidence ?? null,
    focusTestId: input.focusTestId ?? null,
    fromLesson:
      !(BROUGHT_BACK_BY in input.answer) &&
      (Boolean(input.stepId) || input.practiceQuestion?.kind === "lesson"),
    id: input.attemptId ?? id,
    isCorrect: input.graded.isCorrect,
    isPlacement: input.isPlacement ?? false,
    itemId: input.itemId ?? null,
    mockExamId: input.mockExamId ?? null,
    score: input.graded.score ?? null,
    skillId: input.skillId ?? null,
    stepId: input.stepId ?? null,
    studySessionId: input.studySessionId ?? null,
    targetLanguage: input.targetLanguage ?? null,
    userId: input.userId,
    ...getLearnerLocalTime({ date: answeredAt, timeZone: input.timeZone }),
  };
}

/** An attempt that records no learning, such as a placement answer the learner skipped. */
export function createLearnerAttempt({
  answeredAt,
  input,
  transaction = db,
}: {
  answeredAt: Date;
  input: LearnerAnswer;
  transaction?: TransactionClient;
}) {
  return transaction
    .insert(tables.attempts)
    .values(toAttemptData({ answeredAt, input }))
    .returning()
    .then(foundRow);
}

/**
 * Inserts every answer of a batch in one statement and returns the rows it wrote, in order. Answers
 * recorded together share a moment, so their ids rise in answer order to keep it.
 */
export async function insertLearnerAttempts(
  answers: readonly { answeredAt: Date; input: LearnerAnswer }[],
  transaction: TransactionClient,
): Promise<Attempt[]> {
  const ids = answers.map(() => randomUUIDv7()).toSorted();

  const rows = answers.map((answer, index) => ({
    ...toAttemptData({ ...answer, id: ids[index] }),
    cause: null,
  }));

  // One statement with an array per column: a parameter per value costs more than the write.
  await transaction.execute(sql`
    INSERT INTO attempts (id, user_id, step_id, item_id, skill_id, study_session_id, mock_exam_id,
      focus_test_id, answer, target_language, is_correct, from_lesson, evidence, is_placement, score,
      duration_ms, answered_at, local_date, hour)
    SELECT * FROM unnest(
      ${sql.param(rows.map((row) => row.id))}::uuid[],
      ${sql.param(rows.map((row) => row.userId))}::uuid[],
      ${sql.param(rows.map((row) => row.stepId))}::uuid[],
      ${sql.param(rows.map((row) => row.itemId))}::uuid[],
      ${sql.param(rows.map((row) => row.skillId))}::uuid[],
      ${sql.param(rows.map((row) => row.studySessionId))}::uuid[],
      ${sql.param(rows.map((row) => row.mockExamId))}::uuid[],
      ${sql.param(rows.map((row) => row.focusTestId))}::uuid[],
      ${sql.param(rows.map((row) => JSON.stringify(row.answer)))}::jsonb[],
      ${sql.param(rows.map((row) => row.targetLanguage))}::varchar[],
      ${sql.param(rows.map((row) => row.isCorrect))}::boolean[],
      ${sql.param(rows.map((row) => row.fromLesson))}::boolean[],
      ${sql.param(rows.map((row) => row.evidence))}::"AttemptEvidence"[],
      ${sql.param(rows.map((row) => row.isPlacement))}::boolean[],
      ${sql.param(rows.map((row) => row.score))}::float8[],
      ${sql.param(rows.map((row) => row.durationMs))}::int[],
      ${sql.param(rows.map((row) => row.answeredAt.toISOString()))}::timestamp[],
      ${sql.param(rows.map((row) => toIsoDay(row.localDate)))}::date[],
      ${sql.param(rows.map((row) => row.hour))}::smallint[]
    )
  `);

  return rows;
}

/** What the answer changed in the notebook, kept on its attempt; null when nothing did. */
export function getAttemptAttribution({
  attempt,
  cause,
  fixedMistakeIds,
  glasses,
  notebookMistake,
  replayed,
}: {
  attempt: Attempt;
  cause: MistakeCause | null;
  fixedMistakeIds: string[];
  glasses: BuddyGlasses | null;
  notebookMistake?: Pick<Mistake, "id" | "attemptId">;
  replayed: boolean;
}): Attempt | null {
  const exactReplay = attempt.evidence === "independent" && replayed;
  const answer = isJsonObject(attempt.answer) ? attempt.answer : {};

  const mockMistakeId =
    attempt.mockExamId && notebookMistake?.attemptId !== attempt.id
      ? notebookMistake?.id
      : undefined;

  const mockReplay = Boolean(attempt.mockExamId && replayed);

  const recorded = {
    ...(glasses && { earnedGlasses: glasses }),
    ...(fixedMistakeIds.length > 0 || "fixedMistakeIds" in answer ? { fixedMistakeIds } : {}),
    ...(mockMistakeId ? { mockMistakeId } : {}),
    ...(mockReplay ? { mockReplay } : {}),
  };

  const hasRecorded = Object.keys(recorded).length > 0;

  if (!cause && !exactReplay && !hasRecorded) {
    return null;
  }

  return {
    ...attempt,
    answer: hasRecorded ? { ...answer, ...recorded } : attempt.answer,
    cause,
    evidence: exactReplay ? "replay" : attempt.evidence,
  };
}

export async function writeAttemptAttributions(
  attempts: readonly Attempt[],
  transaction: TransactionClient,
): Promise<void> {
  if (attempts.length === 0) {
    return;
  }

  await transaction.execute(sql`
    UPDATE attempts AS attempt
    SET answer = change.answer::jsonb,
      cause = change.cause::"MistakeCause",
      evidence = change.evidence::"AttemptEvidence"
    FROM unnest(
      ${sql.param(attempts.map((attempt) => attempt.id))}::uuid[],
      ${sql.param(attempts.map((attempt) => JSON.stringify(attempt.answer)))}::text[],
      ${sql.param(attempts.map((attempt) => attempt.cause))}::text[],
      ${sql.param(attempts.map((attempt) => attempt.evidence))}::text[]
    ) AS change(id, answer, cause, evidence)
    WHERE attempt.id = change.id
  `);
}
