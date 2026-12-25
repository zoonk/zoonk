import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";

export function toResearchAnalytics({
  goal,
  runId,
}: {
  goal: { id: string; userId: string } | null;
  runId: string;
}): ResearchAnalytics {
  return { contentScope: "shared", distinctId: goal?.userId, goalId: goal?.id, traceId: runId };
}
