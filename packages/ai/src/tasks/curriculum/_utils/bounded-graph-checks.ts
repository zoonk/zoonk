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

/**
 * A bounded goal's first phase answers what it asks in a simple case, never only its prerequisites.
 * A plan short on time keeps that skill whole, so the problem names its absence.
 */
export function findLateOutcome(
  skills: readonly { outcome?: boolean; phase: number }[],
): string | null {
  const first = Math.min(...skills.map((skill) => skill.phase));

  return skills.length === 0 || skills.some((skill) => skill.outcome && skill.phase === first)
    ? null
    : "No skill in the first phase puts the parts together to answer the goal.";
}
