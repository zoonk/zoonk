export function getLessonScreenSkillId({
  lessonSkillIds,
  skillId,
}: {
  lessonSkillIds: readonly string[];
  skillId: string | null;
}): string | null {
  return skillId && lessonSkillIds.includes(skillId) ? skillId : (lessonSkillIds[0] ?? null);
}
