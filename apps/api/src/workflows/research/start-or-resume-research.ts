import { getRun, resumeHook } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";
import { startOnce, waitForRun } from "../_shared/run-token";
import { getExamIdentityToken, getGoalResearchToken, researchWorkflow } from "./research-workflow";
import { recordResearchRunStep } from "./steps/record-research-run-step";

async function nowStep(): Promise<number> {
  "use step";

  return Date.now();
}

async function isStartedSinceStep({ runId, since }: { runId: string; since: number }) {
  "use step";

  const createdAt = await getRun(runId).createdAt;
  return createdAt.getTime() >= since;
}

/** False when no run is waiting to know which exam it is. */
async function wakeIdentityWaitStep(goalId: string): Promise<boolean> {
  "use step";

  try {
    await resumeHook(getExamIdentityToken(goalId), {});
    return true;
  } catch (error) {
    if (HookNotFoundError.is(error)) {
      return false;
    }

    throw error;
  }
}

async function findAnsweringRun(goalId: string): Promise<string> {
  const token = getGoalResearchToken(goalId);
  const since = await nowStep();
  const holder = await startOnce(researchWorkflow, [{ goalId }], token);

  if (
    (await isStartedSinceStep({ runId: holder, since })) ||
    (await wakeIdentityWaitStep(goalId))
  ) {
    return holder;
  }

  await waitForRun(holder);
  return startOnce(researchWorkflow, [{ goalId }], token);
}

/**
 * Researches the goal as the learner just answered it. A run that started after the answer, or was
 * waiting for it, reads it itself; one already researching read the goal before it, so a new run
 * follows once that one ends. The run is recorded before this ask ends, so a rebuild owed
 * with it always finds research to wait for.
 */
export async function startOrResumeResearch(goalId: string): Promise<void> {
  const runId = await findAnsweringRun(goalId);
  await recordResearchRunStep({ goalId, runId });
}
