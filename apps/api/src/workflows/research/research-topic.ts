import { type ResearchTopic } from "@zoonk/ai/tasks/research/research-plan";
import { type ResearchGoal } from "@zoonk/core/library/sources/plan-research";
import { detectChangingFactsStep } from "./steps/detect-changing-facts-step";
import { markProductCheckedStep } from "./steps/product-steps";

export async function detectResearchTopic(goal: ResearchGoal): Promise<ResearchTopic | "none"> {
  const topic = await detectChangingFactsStep({ goal });

  // The skill graph waits for this, so a goal that isn't about a product doesn't wait on research.
  if (topic !== "product") {
    await markProductCheckedStep(goal.id);
  }

  if (topic !== "none" || goal.kind !== "learn" || goal.uploadIds.length > 0) {
    return topic;
  }

  return goal.referenceSyllabi === "needed" ? "syllabus" : "none";
}
