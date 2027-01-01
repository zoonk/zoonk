import { type Course } from "@zoonk/db";

/**
 * The courses from before learning v2 are the only ones, an exam's page aside, that no run made.
 * Their old page stays up until a run writes each part again, and the new part replaces the old in
 * one save.
 */
function isLegacy({ format, instrument, runId }: Pick<Course, "format" | "instrument" | "runId">) {
  return runId === null && instrument === null && format !== "exam";
}

/**
 * An exam's page is written again too, once another of its jobs, phases or papers was read: whatever
 * adds or moves one leaves the page's words without a run.
 */
export function hasLegacyDetails({
  detailsRunId,
  format,
  instrument,
  runId,
}: Pick<Course, "detailsRunId" | "format" | "instrument" | "runId">): boolean {
  return detailsRunId === null && (format === "exam" || isLegacy({ format, instrument, runId }));
}

export function hasLegacyIcon({
  format,
  iconRunId,
  instrument,
  runId,
}: Pick<Course, "format" | "iconRunId" | "instrument" | "runId">): boolean {
  return isLegacy({ format, instrument, runId }) && iconRunId === null;
}
