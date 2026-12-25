import { type TransactionClient, sql } from "@zoonk/db";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { type MistakeReplay, readMistakeReplay } from "../mistake-replay";
import { type RecordedMistakeSnapshot } from "../mistake-snapshot";

type LessonReplay = Extract<MistakeReplay, { kind: "lesson" }>;

export type RefreshedMistake = {
  fixed: boolean;
  id: string;
  movedToStepId: string | null;
  snapshot: RecordedMistakeSnapshot;
};

/** The answer the learner gave when they missed it, to grade again against a corrected question. */
export function readRecordedAnswer(attempt: { answer: unknown } | null) {
  return lessonStepAnswerSchema.safeParse(attempt?.answer).data ?? null;
}

/** The saved replay with another step, or the saved one when that step doesn't parse. */
export function toReplay(saved: LessonReplay, step: unknown): LessonReplay {
  const replay = readMistakeReplay({ replay: { ...saved, lesson: { ...saved.lesson, step } } });
  return replay?.kind === "lesson" ? replay : saved;
}

/**
 * One statement for every learner's copy: a write each would pass the transaction's time limit on a
 * lesson many people missed, and lose the content write it belongs to.
 */
export async function saveRefreshedMistakes(
  tx: TransactionClient,
  mistakes: readonly RefreshedMistake[],
): Promise<void> {
  if (mistakes.length === 0) {
    return;
  }

  const now = new Date().toISOString();

  await tx.execute(sql`
    UPDATE mistakes AS entry
    SET fixed_at = CASE WHEN change.fixed THEN ${now}::timestamp ELSE entry.fixed_at END,
      snapshot = change.snapshot,
      status = CASE WHEN change.fixed THEN 'fixed' ELSE entry.status END,
      step_id = COALESCE(change.step_id, entry.step_id),
      updated_at = ${now}::timestamp
    FROM unnest(
      ${sql.param(mistakes.map((mistake) => mistake.id))}::uuid[],
      ${sql.param(mistakes.map((mistake) => mistake.fixed))}::boolean[],
      ${sql.param(mistakes.map((mistake) => JSON.stringify(mistake.snapshot)))}::jsonb[],
      ${sql.param(mistakes.map((mistake) => mistake.movedToStepId))}::uuid[]
    ) AS change(id, fixed, snapshot, step_id)
    WHERE entry.id = change.id
  `);
}
