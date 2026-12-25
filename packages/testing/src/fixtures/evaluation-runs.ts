import { type EvaluationRun, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

export async function evaluationRunFixture(
  attrs: FixtureAttrs<EvaluationRun, "answers" | "input"> = {},
) {
  return db
    .insert(tables.evaluationRuns)
    .values({
      answers: { reuse: { probability: 0.82, type: "boolean" } },
      contentScope: "shared",
      inputHash: `test-hash-${crypto.randomUUID()}`,
      latencyMs: 180,
      model: "typesafe-ai/jev",
      promptVersion: "test-prompt",
      requestedModel: "typesafe-ai/jev",
      runId: crypto.randomUUID(),
      task: "library-identity-decision",
      ...attrs,
    })
    .returning()
    .then(foundRow);
}
