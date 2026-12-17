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

/** `lacking`: the source graph has no situation of its own in a band the plan still lacks. */
export type GraphBandsFill = "filled" | "lacking" | "notFound" | "notReady" | "unchanged";

type Appended = { graph: PlanGraph | null; lacking: boolean };

/**
 * The situations of `source` in the bands `current` has none in, after its own: the learner's
 * plan and what they finished stay as they are, and the new bands come once those are done. Bands
 * are the saved skills' levels, since that's what the plan sizes from, so a situation the Library
 * matched to an existing skill of another band doesn't fill this one.
 */
async function appendMissingBands({
  current,
  source,
}: {
  current: PlanGraph;
  source: PlanGraph;
}): Promise<Appended> {
  const levels: Record<string, CourseLevel | undefined> = await readSkillLevels(
    [...current.skills, ...source.skills].map((skill) => skill.skillId),
  );

  const bandsOf = (skills: PlanGraph["skills"]) =>
    skills.flatMap((skill) => {
      const level = levels[skill.skillId];
      return level ? [{ level }] : [];
    });

  const missing = new Set(findMissingLanguageBands(bandsOf(current.skills)));
  const planned = new Set(current.skills.map((skill) => skill.skillId));

  const added = source.skills.filter((skill) => {
    const level = levels[skill.skillId];
    return level !== undefined && missing.has(level) && !planned.has(skill.skillId);
  });

  const next = Math.max(-1, ...current.skills.map((skill) => skill.round)) + 1;
  const first = Math.min(...added.map((skill) => skill.round));

  const skills = [
    ...current.skills,
    ...added.map((skill) => ({ ...skill, round: next + skill.round - first })),
  ];

  return {
    graph: added.length > 0 ? { ...current, skills } : null,
    lacking: findMissingLanguageBands(bandsOf(skills)).length > 0,
  };
}

function toFill({ graph, lacking }: Appended): GraphBandsFill {
  if (lacking) {
    return "lacking";
  }

  return graph ? "filled" : "unchanged";
}

/**
 * A paused goal's path is laid out from its graph when the learner resumes it. A goal resumed
 * since the path was read is a conflict, so the retry lays its path out as an active one's.
 */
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

  if (context.goal.status === "active") {
    throw new PlanConflictError();
  }

  const appended = await appendMissingBands({ current: context.state.graph, source });
  const { graph } = appended;

  if (graph) {
    await prisma.$transaction(async (tx) => {
      const plan = await markPlanWrite(tx, context.plan);

      const { count } = await tx.plan.updateMany({
        data: { graph: toStoredGraph(graph), version: { increment: 1 } },
        where: { id: plan.id, inputVersion: plan.inputVersion, version: plan.version },
      });

      if (count === 0) {
        throw new PlanConflictError();
      }
    });
  }

  return toFill(appended);
}

async function fillGraph({
  goalId,
  source,
}: {
  goalId: string;
  source: PlanGraph;
}): Promise<GraphBandsFill> {
  let appended: Appended = { graph: null, lacking: false };

  const { status } = await refreshGoalPath({
    goalId,
    selectUpdate: async (context) => {
      appended = await appendMissingBands({ current: context.state.graph, source });
      return appended.graph && { state: { ...context.state, graph: appended.graph } };
    },
  });

  if (status === "paused") {
    return fillPausedGraph({ goalId, source });
  }

  return status === "refreshed" || status === "unchanged" ? toFill(appended) : status;
}

/**
 * Internal workflow bridge. Language plans made before every graph had to reach the highest aim
 * hold no situations in its bands, so a higher aim plans nothing past them. This adds the bands
 * `source`, a whole graph for the same goal, has, and lays the path out again.
 */
export async function fillLanguageGraphBands(input: {
  goalId: string;
  source: PlanGraph;
}): Promise<GraphBandsFill> {
  return withPlanRetry(() => fillGraph(input));
}
