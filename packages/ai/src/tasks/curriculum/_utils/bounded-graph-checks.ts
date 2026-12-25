import { type CheckedGraphSkill, type SkillGraphProblem } from "./skill-graph-checks";

/** Nothing needs it, so the plan would teach a foundation of the field for its own sake. */
export function findOrphanSupport(skills: readonly CheckedGraphSkill[]): SkillGraphProblem[] {
  const needed = new Set(skills.flatMap((skill) => skill.prerequisites));

  return skills.flatMap((skill) =>
    skill.supporting && !needed.has(skill.key)
      ? [
          {
            code: "orphanSupport" as const,
            keys: [skill.key],
            problem: `"${skill.name}" is supporting, but no skill needs it.`,
          },
        ]
      : [],
  );
}
