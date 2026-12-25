import { type SkillGraph } from "./normalize-skill-graph";

type SkillGraphSkill = SkillGraph["skills"][number];

/** A 3-minute lesson plus its share of practice and reviews, so 420 hours is about 4,200 lessons. */
const STUDY_MINUTES_PER_LESSON = 6;
const MINUTES_PER_HOUR = 60;

function toHours(lessons: number): number {
  return Math.round(((lessons * STUDY_MINUTES_PER_LESSON) / MINUTES_PER_HOUR) * 10) / 10;
}

export function sumSkillHours(skills: readonly SkillGraphSkill[]): number {
  return toHours(skills.reduce((total, skill) => total + skill.estimatedLessons, 0));
}

export function normalizeRounds({
  skills,
  keepRoundSlots = false,
  roundCount,
}: {
  skills: readonly SkillGraphSkill[];
  keepRoundSlots?: boolean;
  roundCount: number;
}): { roundCount: number; skills: SkillGraphSkill[] } {
  const taught = new Set(skills.map((skill) => skill.phase));

  const used = Array.from({ length: roundCount }, (_, index) => index + 1).filter(
    (number) => keepRoundSlots || taught.has(number),
  );

  const renumber = new Map(used.map((number, index) => [number, index + 1]));

  return {
    roundCount: used.length,
    skills: skills.map((skill) => ({ ...skill, phase: renumber.get(skill.phase) ?? 1 })),
  };
}
