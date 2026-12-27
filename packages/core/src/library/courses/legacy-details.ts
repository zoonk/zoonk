import { type Course } from "@zoonk/db";

/**
 * The courses from before learning v2 are the only ones no run made. Their old page stays up until
 * a run writes each part again, and the new part replaces the old in one save.
 */
export function hasLegacyDetails({
  detailsRunId,
  instrument,
  runId,
}: Pick<Course, "detailsRunId" | "instrument" | "runId">): boolean {
  return runId === null && detailsRunId === null && instrument === null;
}

export function hasLegacyIcon({
  iconRunId,
  instrument,
  runId,
}: Pick<Course, "iconRunId" | "instrument" | "runId">): boolean {
  return runId === null && iconRunId === null && instrument === null;
}
