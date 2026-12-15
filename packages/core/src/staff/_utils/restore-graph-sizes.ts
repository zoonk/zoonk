import { type CourseLevel } from "@zoonk/db";
import { type PlanGraph, type PlanGraphSkill } from "../../plans/path/plan-state";

function sumOf(counts: Iterable<number>): number {
  return [...counts].reduce((sum, count) => sum + count, 0);
}

function ownSize(skill: PlanGraphSkill): number {
  return skill.graphLessons ?? skill.lessons;
}

export function countLessons(graph: PlanGraph): number {
  return sumOf(graph.skills.map((skill) => skill.lessons));
}

/**
 * A language plan with its situations back at the sizes of the skill graph it was made from,
 * which its sizing used to stretch to a band's hours. A situation that graph doesn't list shrinks
 * by its band's ratio only when the band was stretched, since a band was stretched in proportion.
 * Null when every situation already has its graph's size.
 */
export function restoreGraphSizes({
  bands,
  graph,
  sizes,
}: {
  bands: ReadonlyMap<string, CourseLevel | null>;
  graph: PlanGraph;
  /** The lessons the plan's own skill graph gives each situation. */
  sizes: ReadonlyMap<string, number>;
}): PlanGraph | null {
  const bandOf = (skill: PlanGraphSkill) => bands.get(skill.skillId) ?? null;

  const ratios = new Map(
    [...Map.groupBy(graph.skills, bandOf)].map(([band, skills]) => {
      const known = skills.filter((skill) => sizes.has(skill.skillId));
      const stored = sumOf(known.map((skill) => ownSize(skill)));
      const given = sumOf(known.map((skill) => sizes.get(skill.skillId) ?? 0));

      return [band, stored > 0 ? Math.min(1, given / stored) : 1] as const;
    }),
  );

  const restore = (skill: PlanGraphSkill) =>
    sizes.get(skill.skillId) ??
    Math.max(1, Math.round(ownSize(skill) * (ratios.get(bandOf(skill)) ?? 1)));

  if (graph.skills.every((skill) => restore(skill) === ownSize(skill))) {
    return null;
  }

  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      const { graphLessons: _graphLessons, ...rest } = skill;
      const lessons = restore(skill);
      return lessons === ownSize(skill) ? skill : { ...rest, lessons };
    }),
  };
}
