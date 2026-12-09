import "server-only";
import { type Goal } from "@zoonk/db";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { listCurrentUserSkills } from "../../learner/list-current-user-skills";
import { countGoalMistakes } from "../../mistakes/count-goal-mistakes";
import { parsePlanGraph } from "../../plans/path/plan-state";
import {
  type PathGoalPreparationResult,
  getPathGoalPreparation,
} from "../../preparation/get-goal-preparation";
import { buildPathStillNeeded } from "../../preparation/still-needed";
import { resolveViewGoal } from "../_utils/resolve-view-goal";

export type PathProgressView = {
  goal: Pick<Goal, "id" | "kind" | "title"> & { displayName: string };
  mistakes: { open: number };
  preparation: Extract<PathGoalPreparationResult, { status: "ready" }>["preparation"] | null;
  stillNeeded: ReturnType<typeof buildPathStillNeeded>;
};

export async function getPathProgressView(
  input: { goalId?: string } = {},
): Promise<
  | { status: "noGoal" | "notFound" | "unauthorized" }
  | { progress: PathProgressView; status: "ready" }
> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const explain = goal.kind === "explain";

  const [preparation, skills, mistakes, saved] = await Promise.all([
    explain ? null : getPathGoalPreparation(goal.id),
    listCurrentUserSkills({ goalId: goal.id }),
    countGoalMistakes({ goalId: goal.id }),
    readSavedPlan(goal.userId, goal.id),
  ]);

  if ((preparation && preparation.status !== "ready") || skills.status !== "ready") {
    return { status: "notFound" };
  }

  const graph = parsePlanGraph(saved?.graph);

  return {
    progress: {
      goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
      mistakes: { open: mistakes.status === "ready" ? mistakes.open : 0 },
      preparation: preparation?.status === "ready" ? preparation.preparation : null,
      stillNeeded: buildPathStillNeeded({
        goalKind: goal.kind,
        skills: explain ? [] : skills.skills,
        weights: new Map(graph.skills.map((skill) => [skill.skillId, skill.weight])),
      }),
    },
    status: "ready",
  };
}
