import { type EvaluationRun, prisma } from "@zoonk/db";
import { type FixtureAttrs, jsonAttrs } from "./_utils/fixture-attrs";

export async function evaluationRunFixture(
  attrs: FixtureAttrs<EvaluationRun, "answers" | "input"> = {},
) {
  return prisma.orm.public.EvaluationRun.create({
    answers: { reuse: { probability: 0.82, type: "boolean" } },
    contentScope: "shared",
    inputHash: `test-hash-${crypto.randomUUID()}`,
    latencyMs: 180,
    model: "typesafe-ai/jev",
    promptVersion: "test-prompt",
    requestedModel: "typesafe-ai/jev",
    runId: crypto.randomUUID(),
    task: "library-identity-decision",
    ...jsonAttrs(attrs),
  });
}
