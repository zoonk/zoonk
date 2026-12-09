import "server-only";
import { type Goal } from "@zoonk/db";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { listCurrentUserSkills } from "../../learner/list-current-user-skills";
import { countGoalMistakes } from "../../mistakes/count-goal-mistakes";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { loadStillNeededWork } from "../../preparation/_utils/load-still-needed-work";
import {
  type GoalPreparationResult,
  type PathGoalPreparationResult,
  getGoalPreparation,
  getPathGoalPreparation,
} from "../../preparation/get-goal-preparation";
import {
  type StillNeeded,
  buildPathStillNeeded,
  buildStillNeeded,
} from "../../preparation/still-needed";
import { resolveViewGoal } from "../_utils/resolve-view-goal";

type Preparation = Extract<GoalPreparationResult, { status: "ready" }>["preparation"];

/** Estimated exam scores require a completed mock. */
export type ProgressView = {
  goal: Pick<Goal, "id" | "kind" | "title"> & { displayName: string; targetDate: string | null };
  mistakes: { open: number };
  /** Null for a quick explanation: one answer, not a goal to prepare for. */
  preparation: Preparation | null;
  stillNeeded: StillNeeded;
};

export type ProgressViewResult =
  | { progress: ProgressView; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

/** Requires ownership of the requested or default active goal. */
export async function getProgressView(
  input: { goalId?: string } = {},
): Promise<ProgressViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;

  const isExplanation = goal.kind === "explain";

  const [preparation, skills, mistakes, work] = await Promise.all([
    isExplanation ? null : getGoalPreparation(goal.id),
    listCurrentUserSkills({ goalId: goal.id }),
    countGoalMistakes({ goalId: goal.id }),
    loadStillNeededWork(goal),
  ]);

  if ((preparation && preparation.status !== "ready") || skills.status !== "ready") {
    return { status: "notFound" };
  }

  return {
    progress: {
      goal: {
        displayName: goal.displayName,
        id: goal.id,
        kind: goal.kind,
        targetDate: goal.targetDate ? toIsoDate(goal.targetDate) : null,
        title: goal.title,
      },
      mistakes: { open: mistakes.status === "ready" ? mistakes.open : 0 },
      preparation: preparation?.status === "ready" ? preparation.preparation : null,
      stillNeeded: buildStillNeeded({
        goalKind: goal.kind,
        skills: isExplanation ? [] : skills.skills,
        ...work,
      }),
    },
    status: "ready",
  };
}

export type PathProgressView = Omit<ProgressView, "goal" | "preparation" | "stillNeeded"> & {
  goal: Omit<ProgressView["goal"], "targetDate">;
  preparation: Extract<PathGoalPreparationResult, { status: "ready" }>["preparation"] | null;
  stillNeeded: ReturnType<typeof buildPathStillNeeded>;
};

export async function getPathProgressView(
  input: { goalId?: string } = {},
): Promise<
  Exclude<ProgressViewResult, { status: "ready" }> | { progress: PathProgressView; status: "ready" }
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
      preparation: preparation?.preparation ?? null,
      stillNeeded: buildPathStillNeeded({
        goalKind: goal.kind,
        skills: explain ? [] : skills.skills,
        weights: new Map(graph.skills.map((skill) => [skill.skillId, skill.weight])),
      }),
    },
    status: "ready",
  };
}
