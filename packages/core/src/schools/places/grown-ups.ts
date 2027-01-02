import { type Grade } from "./place-schema";

const GROWN_UP = 18;

export function isGrownUp({ age }: Pick<Grade, "age">): boolean {
  return age >= GROWN_UP;
}

/**
 * A university or a college, by the one thing that makes it different here: everyone who studies there is a grown-up.
 * Nobody answers for them at home, and the law about children isn't theirs. A school's own changes say it, since no
 * country's grades do.
 */
export function isForGrownUps({
  stages = [],
}: {
  stages?: readonly { grades: readonly Pick<Grade, "age">[] }[];
}): boolean {
  const grades = stages.flatMap((stage) => stage.grades);
  return grades.length > 0 && grades.every((grade) => isGrownUp(grade));
}
