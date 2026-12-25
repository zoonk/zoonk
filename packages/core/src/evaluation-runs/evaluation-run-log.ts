import "server-only";
import { type EvaluationRunRecord } from "@zoonk/ai/evaluate/evaluation-run-sink";
import { db, isForeignKeyError, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

/** Shared-content evaluations outlive their initiator; personal-text evaluations leave with the learner and goal. */
function toRow(run: EvaluationRunRecord) {
  const personal = run.contentScope === "personal";

  return {
    answers: run.answers,
    contentScope: run.contentScope,
    goalId: personal && isUuid(run.goalId) ? run.goalId : null,
    input: run.input ?? null,
    inputHash: run.inputHash,
    latencyMs: run.latencyMs,
    model: run.model,
    promptVersion: run.promptVersion,
    requestedModel: run.requestedModel,
    runId: run.runId,
    task: run.task,
    traceId: run.traceId ?? null,
    userId: personal && isUuid(run.distinctId) ? run.distinctId : null,
  };
}

export async function recordEvaluationRun(run: EvaluationRunRecord): Promise<void> {
  const row = toRow(run);

  try {
    await db.insert(tables.evaluationRuns).values(row);
  } catch (error) {
    if (!isForeignKeyError(error)) {
      throw error;
    }

    await db
      .insert(tables.evaluationRuns)
      .values({ ...row, goalId: null, input: null, userId: null });
  }
}
