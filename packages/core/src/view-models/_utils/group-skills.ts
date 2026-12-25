type RecallSkill = {
  fading: boolean;
  name: string;
  retrievability: number | null;
  skillId: string;
};

export function listFadingSkills({
  dayEndRecall,
  skills,
}: {
  dayEndRecall: ReadonlyMap<string, number | null>;
  skills: readonly RecallSkill[];
}) {
  const recallOf = (skill: RecallSkill) => dayEndRecall.get(skill.skillId) ?? 1;

  return skills
    .filter((skill) => skill.fading)
    .toSorted((a, b) => recallOf(a) - recallOf(b))
    .map(({ name, retrievability, skillId }) => ({ name, retrievability, skillId }));
}
