import { type ContentStage } from "@zoonk/db/enums";

/** Oldest readers first. Null is today's, for teens and adults. */
export const STAGES = [
  null,
  "youngTeens",
  "children",
  "firstReaders",
] as const satisfies (ContentStage | null)[];

/** The youngest reader each stage was written for. Without one, a lesson is today's, for teens and adults. */
const YOUNGEST: Record<ContentStage | "everyoneElse", number> = {
  children: 8,
  everyoneElse: 15,
  firstReaders: 6,
  youngTeens: 11,
};

/** The oldest readers' words somebody this old can take. Undefined for a child nobody writes for yet. */
export function pickStage(age: number): ContentStage | null | undefined {
  return STAGES.find((stage) => isOldEnough({ age, stage }));
}

/** The youngest reader of what's written for a stage, whom all of it must suit. */
export function getStageAge(stage: ContentStage | null): number {
  return YOUNGEST[stage ?? "everyoneElse"];
}

export function canWriteFor(age: number): boolean {
  return pickStage(age) !== undefined;
}

/** A child never gets a lesson written for someone older. An older student may be given a simpler one. */
export function isOldEnough({ age, stage }: { age: number; stage: ContentStage | null }): boolean {
  return age >= YOUNGEST[stage ?? "everyoneElse"];
}

/** Everything somebody this old may be given, their own age's words first. */
export function listStagesFor(age: number): (ContentStage | null)[] {
  return STAGES.filter((stage) => isOldEnough({ age, stage }));
}

/** The youngest a class's courses are for, whom what's asked of all of it must suit. */
export function getYoungest({ courses }: { courses: readonly { age: number }[] }): number | null {
  return courses.length > 0 ? Math.min(...courses.map(({ age }) => age)) : null;
}

/** A class of several grades is offered what suits its oldest: who's too young for it is left out later. */
export function getOldest({
  students,
}: {
  students: readonly { age: number | null }[];
}): number | null {
  const ages = students.flatMap(({ age }) => age ?? []);
  return ages.length > 0 ? Math.max(...ages) : null;
}

/** What some students are given suits the youngest of them. For no one in particular, it suits the class's oldest. */
export function getAgeToSuit({
  personIds,
  students,
}: {
  personIds: readonly string[];
  students: readonly { age: number | null; personId: string }[];
}): number | null {
  const ages = students.flatMap(({ age, personId }) =>
    personIds.includes(personId) ? (age ?? []) : [],
  );

  return ages.length > 0 ? Math.min(...ages) : getOldest({ students });
}
