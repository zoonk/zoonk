const MAX_SKILL_LESSONS = 60;

/** A whole number of lessons from one to a chapter-sized skill's most. */
export function toSkillLessons(value: number): number {
  return Math.min(MAX_SKILL_LESSONS, Math.max(1, Math.round(value)));
}

/** The most lessons one situation of a language course holds; a bigger one is two situations. */
export const MAX_SITUATION_LESSONS = 8;
