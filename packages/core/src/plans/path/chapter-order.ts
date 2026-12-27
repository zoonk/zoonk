import { type GoalKind } from "@zoonk/db";
import { type ChapterOrder } from "./chapter-turns";
import { getSkillArea } from "./graph-areas";
import { type PlanGraph, type PlanSettings } from "./plan-state";
import { findSeparateSubjects } from "./separate-subjects";
import { getSteer } from "./teaching-queue";

type Planned = {
  graph: PlanGraph;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  settings: PlanSettings;
};

/** The turns a learn goal's subjects take when they don't build on each other, or null. */
export function mixSubjects({
  graph,
  prerequisites,
  settings,
}: Planned): Extract<ChapterOrder, { kind: "mixed" }> | null {
  // A course's plan keeps the course's own order.
  const subjects = graph.courseOutline
    ? null
    : findSeparateSubjects({ prerequisites, skills: graph.skills });

  return (
    subjects && {
      kind: "mixed",
      skills: graph.skills.map((skill) => {
        const { skillId } = skill;
        const area = getSkillArea(skill);

        return {
          skillId,
          subject: subjects.get(skillId) ?? area,
          ...getSteer({ area, settings, skillId }),
        };
      }),
    }
  );
}

export function getChapterOrder({
  goal,
  skills,
  ...planned
}: Planned & {
  goal: { kind: GoalKind };
  skills: Extract<ChapterOrder, { kind: "exam" }>["skills"];
}): ChapterOrder {
  if (goal.kind === "exam") {
    return { graph: planned.graph, kind: "exam", skills };
  }

  const mixed = goal.kind === "learn" ? mixSubjects(planned) : null;
  return mixed ?? { kind: goal.kind, plays: Boolean(planned.graph.courseOutline?.instrument) };
}
