import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { onlyLearner } from "@zoonk/core/library/private-to";
import {
  type ConnectionRequest,
  listGoalsOwingConnections,
  loadConnectionRequest,
  savePlanConnections,
  writePlanConnections,
} from "@zoonk/core/plans/plan-goal-connections";
import { type GoalRunContext } from "../../goals/goal-run-context";

export async function listGoalsOwingConnectionsStep(): Promise<string[]> {
  "use step";

  return listGoalsOwingConnections();
}

export async function loadConnectionRequestStep(goalId: string): Promise<ConnectionRequest | null> {
  "use step";

  return loadConnectionRequest(goalId);
}

export async function writePlanConnectionsStep({
  analytics,
  generalGoal,
  language,
  request,
  workflowRunId,
}: GoalRunContext & { generalGoal: string; language: string; request: ConnectionRequest }): Promise<
  Record<string, string>
> {
  "use step";

  // The sentences are this learner's plan's, so their cost is theirs.
  const scope = onlyLearner(request.userId);

  return writePlanConnections({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    goal: generalGoal,
    language,
    request,
  });
}

export async function savePlanConnectionsStep(
  input: Parameters<typeof savePlanConnections>[0],
): Promise<boolean> {
  "use step";

  return savePlanConnections(input);
}
