import "server-only";
import { type CourseLevel, prisma } from "@zoonk/db";
import { readSkillLevels } from "../../library/curriculum/save-goal-skills";
import { markPlanWrite } from "../../plans/_utils/mark-plan-write";
import { loadPlanAtToken } from "../../plans/_utils/plan-token";
import { type PlanGraph } from "../../plans/path/plan-state";
import { toStoredGraph } from "../../plans/path/stored-graph";
import { PlanConflictError, withPlanRetry } from "../../plans/plan-conflict";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { findMissingLanguageBands } from "./language-bands";

export type GraphBandsFill = "filled" | "notFound" | "notReady" | "unchanged";

/**
 * The situations of `source` in the bands `current` has none in, after its own: the learner's
 * plan and what they finished stay as they are, and the new bands come once those are done.
 */
async function appendMissingBands({
  current,
  source,
}: {
  current: PlanGraph;
  source: PlanGraph;
}): Promise<PlanGraph | null> {
  const levels: Record<string, CourseLevel | undefined> = await readSkillLevels(
    [...current.skills, ...source.skills].map((skill) => skill.skillId),
  );

  const written = current.skills.flatMap((skill) => {
    const level = levels[skill.skillId];
    return level ? [{ level }] : [];
  });

  const missing = new Set(findMissingLanguageBands(written));
  const planned = new Set(current.skills.map((skill) => skill.skillId));

  const added = source.skills.filter((skill) => {
    const level = levels[skill.skillId];
    return level !== undefined && missing.has(level) && !planned.has(skill.skillId);
  });

  if (added.length === 0) {
    return null;
  }

  const next = Math.max(-1, ...current.skills.map((skill) => skill.round)) + 1;
  const first = Math.min(...added.map((skill) => skill.round));

  return {
    ...current,
    skills: [
      ...current.skills,
      ...added.map((skill) => ({ ...skill, round: next + skill.round - first })),
    ],
  };
}

/** A paused goal's path is laid out from its graph when the learner resumes it. */
async function fillPausedGraph({
  goalId,
  source,
}: {
  goalId: string;
  source: PlanGraph;
}): Promise<GraphBandsFill> {
  const context = await loadPlanAtToken(goalId);

  if (!context) {
    return "notFound";
  }

  const filled = await appendMissingBands({ current: context.state.graph, source });

  if (!filled) {
    return "unchanged";
  }

  await prisma.$transaction(async (tx) => {
    const plan = await markPlanWrite(tx, context.plan);

    const { count } = await tx.plan.updateMany({
      data: { graph: toStoredGraph(filled), version: { increment: 1 } },
      where: { id: plan.id, inputVersion: plan.inputVersion, version: plan.version },
    });

    if (count === 0) {
      throw new PlanConflictError();
    }
  });

  return "filled";
}

/**
 * Internal workflow bridge. Language plans made before every graph had to reach the highest aim
 * hold no situations in its bands, so a higher aim plans nothing past them. This adds the bands
 * `source`, a whole graph for the same goal, has, and lays the path out again.
 */
export async function fillLanguageGraphBands({
  goalId,
  source,
}: {
  goalId: string;
  source: PlanGraph;
}): Promise<GraphBandsFill> {
  const { status } = await refreshGoalPath({
    goalId,
    selectUpdate: async (context) => {
      const filled = await appendMissingBands({ current: context.state.graph, source });
      return filled && { state: { ...context.state, graph: filled } };
    },
  });

  if (status === "paused") {
    return withPlanRetry(() => fillPausedGraph({ goalId, source }));
  }

  return status === "refreshed" ? "filled" : status;
}
