import { type GoalKind } from "@zoonk/db";
import { getSkillArea } from "./graph-areas";
import {
  type PlanGraph,
  type PlanGraphSkill,
  type PlanSettings,
  type WrittenCadence,
} from "./plan-state";

type StudiedPlan = { graph: PlanGraph; settings: Pick<PlanSettings, "skippedAreas"> };
type GoalStudiedPlan = StudiedPlan & { goal: { kind: GoalKind } };

/** Such as a plan on the essay alone: its exam's written test is all the learner came for. */
function studiesOnlyWriting({ graph, settings }: StudiedPlan): boolean {
  return graph.skills.every(
    (skill) => skill.outcome || skill.extra || settings.skippedAreas.includes(getSkillArea(skill)),
  );
}

/**
 * An exam's outcome topics are its written test's: the learner writes answers and gets them
 * corrected, and no lesson teaches how to unless they ask for it or study nothing else.
 */
export function listWrittenPractice({ goal, graph, settings }: GoalStudiedPlan) {
  return new Set<PlanGraphSkill>(
    goal.kind === "exam" && !studiesOnlyWriting({ graph, settings })
      ? graph.skills.filter(({ asked, outcome }) => outcome && !asked)
      : [],
  );
}

/** The topics lessons teach. */
export function withoutWrittenPractice(plan: GoalStudiedPlan): PlanGraph {
  const written = listWrittenPractice(plan);

  return written.size > 0
    ? { ...plan.graph, skills: plan.graph.skills.filter((skill) => !written.has(skill)) }
    : plan.graph;
}

/** Areas with no lesson to put first or cut: a learner can only leave one out or bring it back. */
export function listWrittenOnlyAreas(plan: GoalStudiedPlan): string[] {
  const taught = new Set(withoutWrittenPractice(plan).skills.map((skill) => getSkillArea(skill)));
  const areas = new Set([...listWrittenPractice(plan)].map((skill) => getSkillArea(skill)));
  return [...areas].filter((area) => !taught.has(area));
}

/** The learner's own choice, or close to the exam, or all along for one who studies nothing else. */
export function getWrittenCadence({
  graph,
  settings,
}: {
  graph: PlanGraph;
  settings: Pick<PlanSettings, "skippedAreas" | "writtenCadenceChoice">;
}): WrittenCadence {
  return (
    settings.writtenCadenceChoice ??
    (studiesOnlyWriting({ graph, settings }) ? "weekly" : "finalWeeks")
  );
}
