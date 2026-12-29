import "server-only";
import { type Goal } from "@zoonk/db";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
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

type PathStanding = Pick<PathProgressView, "preparation" | "stillNeeded">;
type ProgressUnavailable = { status: "noGoal" | "notFound" | "unauthorized" };

async function loadStanding(goal: Goal): Promise<PathStanding | null> {
  const explain = goal.kind === "explain";

  const [preparation, skills, saved] = await Promise.all([
    explain ? null : getPathGoalPreparation(goal.id),
    listCurrentUserSkills({ goalId: goal.id }),
    readSavedPlan(goal.userId, goal.id),
  ]);

  if ((preparation && preparation.status !== "ready") || skills.status !== "ready") {
    return null;
  }

  const graph = parsePlanGraph(saved?.graph);

  const standing = {
    preparation: preparation?.status === "ready" ? preparation.preparation : null,
    stillNeeded: buildPathStillNeeded({
      goalKind: goal.kind,
      skills: explain ? [] : skills.skills,
      weights: new Map(graph.skills.map((skill) => [skill.skillId, skill.weight])),
    }),
  };

  return inLearnerScript(standing, { language: getGoalContentLanguage(goal), userId: goal.userId });
}

export async function getPathStanding(): Promise<
  ProgressUnavailable | { standing: PathStanding; status: "ready" }
> {
  "use cache: private";

  const resolved = await resolveViewGoal();

  if (resolved.status !== "ready") {
    return resolved;
  }

  const standing = await loadStanding(resolved.goal);

  return standing ? { standing, status: "ready" } : { status: "notFound" };
}

export async function getPathProgressView(
  input: { goalId?: string } = {},
): Promise<ProgressUnavailable | { progress: PathProgressView; status: "ready" }> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;

  const [standing, mistakes] = await Promise.all([
    loadStanding(goal),
    countGoalMistakes({ goalId: goal.id }),
  ]);

  if (!standing) {
    return { status: "notFound" };
  }

  return {
    progress: {
      ...standing,
      goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
      mistakes: { open: mistakes.status === "ready" ? mistakes.open : 0 },
    },
    status: "ready",
  };
}
