import "server-only";
import { startOnce } from "@/workflows/_shared/run-token";
import { getGoalResearchToken, researchWorkflow } from "@/workflows/research/research-workflow";

/** A goal's own research runs once at a time; an upload that answers its ask starts a run of its own. */
export function startResearch(goalId: string): Promise<string> {
  return startOnce(researchWorkflow, [{ goalId }], getGoalResearchToken(goalId));
}
