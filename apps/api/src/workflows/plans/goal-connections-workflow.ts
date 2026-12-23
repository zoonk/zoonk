import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { isPrivateScope } from "@zoonk/core/library/private-to";
import { getWorkflowMetadata } from "workflow";
import { startOnce } from "../_shared/run-token";
import { type GoalRunContext } from "../goals/goal-run-context";
import { decideGoalScopeStep, loadGoalCurriculumStep } from "../goals/steps/goal-curriculum-steps";
import {
  listGoalsOwingConnectionsStep,
  loadConnectionRequestStep,
  savePlanConnectionsStep,
  writePlanConnectionsStep,
} from "./steps/goal-connections-steps";

export function getGoalConnectionsToken(goalId: string): string {
  return `goal-connections:${goalId}`;
}

/** The general form a shared graph read; null for a goal whose plan is private or not narrow. */
async function readGeneralGoal({
  context,
  generalGoal,
  inputs,
}: {
  context: GoalRunContext;
  generalGoal?: string | null;
  inputs: GoalCurriculumInputs;
}): Promise<string | null> {
  if (!buildsBoundedPath({ ...inputs.graphPrompt, hasMaterial: inputs.hasMaterial })) {
    return null;
  }

  if (generalGoal !== undefined) {
    return generalGoal;
  }

  const scope = await decideGoalScopeStep({ ...context, inputs });
  return isPrivateScope(scope) ? null : scope.generalGoal;
}

/**
 * Writes why a narrow goal's plan needs each skill, for the learner to read before a lesson the
 * shared Library wrote for everyone. It reads only the goal's general form and the Library's names
 * for its skills, never the learner's words. A goal with neither still gets marked, so it isn't
 * owed again. A writer that fails every retry marks the plan too, so no sweep pays for it again.
 */
export async function goalConnectionsWorkflow({
  analytics,
  generalGoal,
  goalId,
}: {
  analytics?: GoalRunContext["analytics"];
  /** The general form the build just decided, so it isn't decided again; omitted, it's re-read. */
  generalGoal?: string | null;
  goalId: string;
}): Promise<number> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const request = await loadConnectionRequestStep(goalId);
  const inputs = request ? await loadGoalCurriculumStep(goalId) : null;

  if (!request || !inputs) {
    return 0;
  }

  const context = { analytics: analytics ?? { distinctId: request.userId, goalId }, workflowRunId };

  const goal = await readGeneralGoal({ context, generalGoal, inputs });

  const connections = goal
    ? await writePlanConnectionsStep({
        ...context,
        generalGoal: goal,
        language: inputs.goal.language,
        request,
      }).catch(async (error: unknown) => {
        // A writer that fails every retry (a refusal, a blank line it keeps leaving) won't do
        // better tomorrow: the plan is marked so the sweep stops paying for it, and a skill the
        // plan gains later owes its sentences again.
        await savePlanConnectionsStep({ connections: {}, request });
        throw error;
      })
    : {};

  await savePlanConnectionsStep({ connections, request });

  return Object.keys(connections).length;
}

/** Plans whose build couldn't write their sentences, and narrow goals built before they existed. */
export async function writeOwedGoalConnections(): Promise<number> {
  const goalIds = await listGoalsOwingConnectionsStep();

  await Promise.all(
    goalIds.map((goalId) =>
      startOnce(goalConnectionsWorkflow, [{ goalId }], getGoalConnectionsToken(goalId)),
    ),
  );

  return goalIds.length;
}
