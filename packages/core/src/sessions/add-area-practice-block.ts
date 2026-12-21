import "server-only";
import { prisma } from "@zoonk/db";
import { listRemovedSkillIds, unique } from "../learner/_utils/goal-plan-projection";
import { loadAreaTitles } from "../learner/_utils/goal-skill-graph";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { loadPlanEntries } from "../learner/_utils/plan-entries";
import { parsePlanGraph } from "../plans/path/plan-state";
import { type TargetedPracticeResult, addTargetedPracticeBlock } from "./_utils/targeted-practice";
import { type AreaPracticeInput } from "./contract";

export type AreaPracticeResult =
  | TargetedPracticeResult
  | { status: "goalNotActive" | "notFound" | "unauthorized" };

/** A skill can be taught in several chapters. Choose the area before deduplicating. */
async function loadPracticeArea(goalId: string, areaId: string) {
  const loaded = await loadPlanEntries({ goalId, withLeftOut: false });

  if (!loaded) {
    return null;
  }

  const { allEntries, plan, survivorOf } = loaded;

  const removed = listRemovedSkillIds({
    entries: allEntries,
    graph: parsePlanGraph(plan.graph),
    settings: plan.settings,
    survivorOf,
  });

  const entries = allEntries.filter(
    (entry) => entry.areaId === areaId && !removed.has(entry.skillId),
  );

  if (entries.length === 0) {
    return null;
  }

  const titles = await loadAreaTitles({
    entries,
    from: prisma,
    graph: parsePlanGraph(plan.graph),
    items: plan.items,
  });

  const title = titles.get(areaId);

  return title
    ? {
        areaId,
        planItemIds: unique(entries.map((entry) => entry.planItemId).filter(Boolean)),
        skillIds: unique(entries.map((entry) => entry.skillId)),
        title,
      }
    : null;
}

/** Starts extra practice; repeated taps reuse the area's unfinished block. */
export async function addAreaPracticeBlock({
  goalId,
  input,
}: {
  goalId: string;
  input: AreaPracticeInput;
}): Promise<AreaPracticeResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  if (owned.goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const area = await loadPracticeArea(goalId, input.areaId);

  if (!area) {
    return { status: "notFound" };
  }

  return addTargetedPracticeBlock({
    goal: owned.goal,
    target: { ...area, refresh: false },
    timeZone: input.timeZone,
    userId: owned.userId,
  });
}
