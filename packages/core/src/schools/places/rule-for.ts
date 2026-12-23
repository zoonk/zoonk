import { type Grade, type Stage } from "./place-schema";

function findStage({ grade, stages }: { grade: string; stages: Stage[] }): Stage | null {
  return stages.find((stage) => stage.grades.some(({ key }) => key === grade)) ?? null;
}

/**
 * The place's own grade for one a school may have added or renamed: the same key, or else the
 * closest one for children that age or younger, whose rules are at least as careful. A key alone
 * proves nothing, since a school could give an older grade's key to its youngest children.
 */
export function matchGrade({ grade, stages }: { grade: Grade; stages: Stage[] }): Grade | null {
  const grades = stages.flatMap((stage) => stage.grades);
  const same = grades.find(({ age, key }) => key === grade.key && age <= grade.age);
  const younger = grades.filter(({ age }) => age <= grade.age);
  return same ?? younger.toSorted((a, b) => b.age - a.age)[0] ?? grades[0] ?? null;
}

type Reaching = { for?: string[] };

export function rulesFor<T extends Reaching>({
  grade,
  rules,
  stages,
}: {
  grade: string;
  rules: T[];
  stages: Stage[];
}): T[] {
  const stage = findStage({ grade, stages })?.key;

  return rules.filter(
    ({ for: reach }) =>
      !reach || reach.includes(grade) || (stage !== undefined && reach.includes(stage)),
  );
}

export function ruleFor<T extends Reaching>(options: {
  grade: string;
  rules: T[];
  stages: Stage[];
}): T | null {
  return rulesFor(options)[0] ?? null;
}
