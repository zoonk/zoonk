import { type Course, type Filter } from "@zoonk/db";

/** Written by a company's own people, or by the AI they work with, so it names no model of ours. */
export const COMPANY_WRITER = "company";

export const STAFF_WRITER = "staff";

export const NOT_BY_COMPANY = {
  OR: [{ model: { isNull: true } }, { model: { ne: COMPANY_WRITER } }],
} satisfies Filter<"courses">;

/**
 * Its outline is all it teaches, so no level is missing for us to write: code wrote an instrument's
 * whole, and a company decides what its own course and its team's hold.
 */
export function isWholeCourse({
  instrument,
  model,
  userId,
  visibility,
}: Pick<Course, "instrument" | "model" | "userId" | "visibility">): boolean {
  return (
    instrument !== null || model === COMPANY_WRITER || (visibility === "private" && userId === null)
  );
}
