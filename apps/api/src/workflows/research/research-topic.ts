import { type ResearchTopic } from "@zoonk/ai/tasks/research/research-plan";
import { type ReferenceSyllabusNeed } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { type ResearchGoal } from "@zoonk/core/library/sources/plan-research";
import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { detectChangingFactsStep } from "./steps/detect-changing-facts-step";
import { loadResearchGoalStep } from "./steps/load-research-goal-step";
import { markProductCheckedStep } from "./steps/product-steps";

const PURPOSE_POLL = "3s";
/** No longer than the plan's build waits for the same answer, since the build waits for this research. */
const MAX_PURPOSE_POLLS = 10;

async function waitForPurpose(goal: ResearchGoal): Promise<ReferenceSyllabusNeed> {
  if (goal.referenceSyllabi !== "awaitingPurpose") {
    return goal.referenceSyllabi;
  }

  const latest = await repeatUntil({
    done: (loaded) => loaded?.referenceSyllabi !== "awaitingPurpose",
    run: () => loadResearchGoalStep(goal.id),
    times: MAX_PURPOSE_POLLS,
    wait: () => sleep(PURPOSE_POLL),
  });

  return latest?.referenceSyllabi ?? "notNeeded";
}

export async function detectResearchTopic(goal: ResearchGoal): Promise<ResearchTopic | "none"> {
  const topic = await detectChangingFactsStep({ goal });

  // The skill graph waits for this, so a goal that isn't about a product doesn't wait on research.
  if (topic !== "product") {
    await markProductCheckedStep(goal.id);
  }

  if (topic !== "none" || goal.kind !== "learn" || goal.uploadIds.length > 0) {
    return topic;
  }

  const need = await waitForPurpose(goal);

  return need === "needed" ? "syllabus" : "none";
}
