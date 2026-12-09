import { type PlanGraph } from "./plan-state";

export function withAskedExtras(graph: PlanGraph, asked?: readonly string[]): PlanGraph {
  const extras = new Set(asked);
  const skills = graph.skills.filter((skill) => !skill.extra);
  const official = new Set(skills.map((skill) => skill.skillId));

  const selected = (graph.extraSkills ?? []).filter(
    (skill) => extras.has(skill.skillId) && !official.has(skill.skillId),
  );

  return selected.length > 0 || skills.length !== graph.skills.length
    ? { ...graph, skills: [...skills, ...selected.map((skill) => ({ ...skill, extra: true }))] }
    : graph;
}
