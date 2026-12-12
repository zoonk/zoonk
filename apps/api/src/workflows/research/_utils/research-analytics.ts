import { type ChangingFactsParams } from "@zoonk/ai/tasks/research/changing-facts";

export type ResearchAnalytics = NonNullable<ChangingFactsParams["analytics"]>;

export function toResearchAnalytics({
  goal,
  runId,
}: {
  goal: { id: string; userId: string } | null;
  runId: string;
}): ResearchAnalytics {
  return { contentScope: "shared", distinctId: goal?.userId, goalId: goal?.id, traceId: runId };
}
