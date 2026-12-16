import { type PlanGraph, type PlanGraphSkill } from "./plan-state";

function toStoredSkill<Skill extends PlanGraphSkill>(skill: Skill) {
  return { ...skill, phase: skill.round };
}

/**
 * Every write of a plan, exam or language graph goes through this: the release still running when a
 * new one migrates reads a skill's round as `phase` and drops a skill without it.
 */
export function toStoredGraph(graph: PlanGraph) {
  const { extraSkills, optionSkills, skills } = graph;

  return {
    ...graph,
    ...(extraSkills && { extraSkills: extraSkills.map((skill) => toStoredSkill(skill)) }),
    ...(optionSkills && { optionSkills: optionSkills.map((skill) => toStoredSkill(skill)) }),
    skills: skills.map((skill) => toStoredSkill(skill)),
  };
}

function toKeyedSkill({ round, ...skill }: PlanGraphSkill) {
  return { ...skill, phase: round };
}

/** Saved inputs keys hashed the round as `phase`; another name would rewrite every plan once. */
export function toKeyedGraph(graph: PlanGraph) {
  const { extraSkills, optionSkills, skills } = graph;

  return {
    ...graph,
    ...(extraSkills && { extraSkills: extraSkills.map((skill) => toKeyedSkill(skill)) }),
    ...(optionSkills && { optionSkills: optionSkills.map((skill) => toKeyedSkill(skill)) }),
    skills: skills.map((skill) => toKeyedSkill(skill)),
  };
}
