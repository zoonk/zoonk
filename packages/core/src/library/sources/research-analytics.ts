import { type ChangingFactsParams } from "@zoonk/ai/tasks/research/changing-facts";

export type ResearchAnalytics = NonNullable<ChangingFactsParams["analytics"]>;

/**
 * A plan made from the learner's own words is theirs, even when the exam it names is shared, so it
 * counts as personal and never reaches providers that train on prompts.
 */
export function toPlanAnalytics({
  analytics,
  personal,
}: {
  analytics: ResearchAnalytics;
  personal: boolean;
}): ResearchAnalytics {
  return personal ? { ...analytics, contentScope: "personal" } : analytics;
}
