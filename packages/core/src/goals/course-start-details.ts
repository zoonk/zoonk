import { type Goal } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";

/** `endChapterId` ends the plan there, whatever the course holds after it. */
export type CourseStart = { chapterId: string | null; endChapterId?: string | null };

/** A next level keeps its original start address, but follows its resolved course's outline. */
export function unpinnedCourseSourceId(goal: Pick<Goal, "replacesGoalId" | "sourceCourseId">) {
  return goal.replacesGoalId ? null : goal.sourceCourseId;
}

export function readCourseStart(details: Record<string, unknown>): CourseStart | null {
  const start = details.courseStart;

  if (!isJsonObject(start)) {
    return null;
  }

  return {
    chapterId: typeof start.chapterId === "string" ? start.chapterId : null,
    ...(typeof start.endChapterId === "string" && { endChapterId: start.endChapterId }),
  };
}

/** The goal is its chapters and nothing more: no next level follows them. */
export function endsInCourse(goal: { details: unknown }): boolean {
  const start = isJsonObject(goal.details) ? readCourseStart(goal.details) : null;
  return Boolean(start?.endChapterId);
}
