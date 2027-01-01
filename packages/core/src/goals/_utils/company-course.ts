import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type GoalDraft } from "../goal-contract";
import { type CourseGoalOrigin } from "./create-goal-records";

/** What people start on a company's page goes on its bill, so its page starts only its own courses. */
export async function startsOwnCourse({
  courseStart,
  goals,
  organizationId,
}: {
  courseStart?: CourseGoalOrigin;
  goals: readonly GoalDraft[];
  organizationId: string;
}): Promise<boolean> {
  const ids = [...new Set(goals.map((goal) => goal.primaryCourseId ?? null))];

  if (!courseStart || ids.includes(null)) {
    return false;
  }

  const own = await db.$count(
    tables.courses,
    matching.courses({ id: { in: ids.filter((id) => id !== null) }, organizationId }),
  );

  return own === ids.length;
}
