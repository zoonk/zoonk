import "server-only";
import { type Goal } from "@zoonk/db";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { readPlanHead } from "../../learner/facts/saved-plan";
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

type ProgressUnavailable = { status: "noGoal" | "notFound" | "unauthorized" };

/** Undefined when the goal can't be measured; null for a quick explanation, which has nothing to be ready for. */
async function loadPreparation(goal: Goal): Promise<PathProgressView["preparation"] | undefined> {
  if (goal.kind === "explain") {
    return null;
  }

  const result = await getPathGoalPreparation(goal.id);
  return result.status === "ready" ? result.preparation : undefined;
}

async function loadStillNeeded(goal: Goal): Promise<PathProgressView["stillNeeded"] | null> {
  const [skills, saved] = await Promise.all([
    listCurrentUserSkills({ goalId: goal.id }),
    readPlanHead(goal.userId, goal.id),
  ]);

  if (skills.status !== "ready") {
    return null;
  }

  const graph = parsePlanGraph(saved?.graph);

  return buildPathStillNeeded({
    goalKind: goal.kind,
    skills: goal.kind === "explain" ? [] : skills.skills,
    weights: new Map(graph.skills.map((skill) => [skill.skillId, skill.weight])),
  });
}

export type PathPreparation = Omit<NonNullable<PathProgressView["preparation"]>, "areas">;

function withoutAreas({
  areas: _areas,
  ...preparation
}: NonNullable<PathProgressView["preparation"]>): PathPreparation {
  return preparation;
}

/** How prepared the learner is, without each area's own reading, which an exam's page doesn't draw. */
export async function getPathPreparation(): Promise<
  ProgressUnavailable | { preparation: PathPreparation | null; status: "ready" }
> {
  "use cache: private";

  const resolved = await resolveViewGoal();

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const loaded = await loadPreparation(goal);

  if (loaded === undefined) {
    return { status: "notFound" };
  }

  return inLearnerScript(
    { preparation: loaded && withoutAreas(loaded), status: "ready" as const },
    { language: getGoalContentLanguage(goal), userId: goal.userId },
  );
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

  const [preparation, stillNeeded, mistakes] = await Promise.all([
    loadPreparation(goal),
    loadStillNeeded(goal),
    countGoalMistakes({ goalId: goal.id }),
  ]);

  if (preparation === undefined || !stillNeeded) {
    return { status: "notFound" };
  }

  const standing = await inLearnerScript(
    { preparation, stillNeeded },
    { language: getGoalContentLanguage(goal), userId: goal.userId },
  );

  return {
    progress: {
      ...standing,
      goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
      mistakes: { open: mistakes.status === "ready" ? mistakes.open : 0 },
    },
    status: "ready",
  };
}
