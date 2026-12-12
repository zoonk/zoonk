import { type CourseLevel } from "@zoonk/db";
import { type PlanGraph, type PlanGraphSkill } from "../../plans/path/plan-state";

export type SourceGraph = { runId: string | null; sizes: ReadonlyMap<string, number> };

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
 * A language plan with its situations back at their skill graph's sizes, which its sizing used to
 * stretch to a band's hours: the graph it was made from, else another graph's size for the same
 * situation. A situation no graph lists takes its band's ratio, since a band was stretched in
 * proportion. Null when every situation already has its graph's size.
 */
export function restoreGraphSizes({
  bands,
  graph,
  runId,
  sources,
}: {
  bands: ReadonlyMap<string, CourseLevel | null>;
  graph: PlanGraph;
  runId: string | null;
  sources: readonly SourceGraph[];
}): PlanGraph | null {
  const own = sources.find((source) => runId !== null && source.runId === runId)?.sizes;

  const sourceSize = (skillId: string) => {
    const sizes = sources.flatMap((source) => source.sizes.get(skillId) ?? []);
    return own?.get(skillId) ?? (sizes.length > 0 ? Math.min(...sizes) : undefined);
  };

  const ratios = new Map(
    [...Map.groupBy(graph.skills, (skill) => bands.get(skill.skillId) ?? null)].map(
      ([band, skills]) => {
        const known = skills.flatMap((skill) => {
          const size = sourceSize(skill.skillId);
          return size === undefined ? [] : [{ size, stored: ownSize(skill) }];
        });

        const stored = sumOf(known.map((entry) => entry.stored));
        return [band, stored > 0 ? sumOf(known.map((entry) => entry.size)) / stored : 1] as const;
      },
    ),
  );

  const restore = (skill: PlanGraphSkill) =>
    sourceSize(skill.skillId) ??
    Math.max(1, Math.round(ownSize(skill) * (ratios.get(bands.get(skill.skillId) ?? null) ?? 1)));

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
