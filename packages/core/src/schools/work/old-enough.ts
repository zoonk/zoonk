import { type ContentStage } from "@zoonk/db/enums";

/** Oldest readers first. Null is today's, for teens and adults. */
export const STAGES = [null, "youngTeens", "children"] as const satisfies (ContentStage | null)[];

/** The youngest reader each stage was written for. Without one, a lesson is today's, for teens and adults. */
const YOUNGEST: Record<ContentStage | "everyoneElse", number> = {
  children: 8,
  everyoneElse: 15,
  youngTeens: 11,
};

/** A child never gets a lesson written for someone older. An older student may be given a simpler one. */
export function isOldEnough({ age, stage }: { age: number; stage: ContentStage | null }): boolean {
  return age >= YOUNGEST[stage ?? "everyoneElse"];
}

/** The youngest a class's courses are for, whom what's asked of all of it must suit. */
export function getYoungest({ courses }: { courses: readonly { age: number }[] }): number | null {
  return courses.length > 0 ? Math.min(...courses.map(({ age }) => age)) : null;
}
