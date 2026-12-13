type RecallSkill = {
  fading: boolean;
  name: string;
  retrievability: number | null;
  skillId: string;
};

function byRecall(a: Pick<RecallSkill, "retrievability">, b: Pick<RecallSkill, "retrievability">) {
  return (a.retrievability ?? 1) - (b.retrievability ?? 1);
}

export function listFadingSkills(skills: readonly RecallSkill[]) {
  return skills
    .filter((skill) => skill.fading)
    .map(({ name, retrievability, skillId }) => ({ name, retrievability, skillId }))
    .toSorted(byRecall);
}
