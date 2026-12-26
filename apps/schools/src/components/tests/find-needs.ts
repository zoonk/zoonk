import { type TestPage } from "@zoonk/core/schools/tests/get-test";

type Needs = { name: string; of: number; personIds: string[]; skillId: string };

/** The skill the class knows least, with who needs it. Null when everyone who took the test knows it all. */
export function findNeeds(skills: TestPage["skills"]): Needs | null {
  const [weakest] = skills
    .filter(({ of, right }) => of > 0 && right < of)
    .toSorted((a, b) => a.right / a.of - b.right / b.of);

  return weakest
    ? {
        name: weakest.name,
        of: weakest.students.length,
        personIds: weakest.students.flatMap(({ level, personId }) =>
          level === "full" ? [] : [personId],
        ),
        skillId: weakest.skillId,
      }
    : null;
}
