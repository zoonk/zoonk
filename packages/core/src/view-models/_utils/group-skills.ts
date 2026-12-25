type RecallSkill = {
  fading: boolean;
  name: string;
  retrievability: number | null;
  skillId: string;
};

function recallPercent({ retrievability }: Pick<RecallSkill, "retrievability">): number {
  return Math.round((retrievability ?? 1) * 100);
}

export function listFadingSkills(skills: readonly RecallSkill[]) {
  return skills
    .filter((skill) => skill.fading)
    .map(({ name, retrievability, skillId }) => ({ name, retrievability, skillId }))
    .toSorted((a, b) => recallPercent(a) - recallPercent(b));
}
