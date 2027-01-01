import "server-only";
import { type Course, db } from "@zoonk/db";
import { type CourseTarget } from "./course-target";
import { type WrittenCourse, readWrittenCourse } from "./written-course";

function toTeamTarget(
  course: Pick<Course, "id" | "organizationId" | "userId" | "visibility"> | null | undefined,
): CourseTarget | null {
  return course?.visibility === "private" && course.organizationId && !course.userId
    ? { id: course.id, kind: "team" }
    : null;
}

/** Internal workflow bridge: what a course its company asked for is written for. */
export async function findCourseTarget(courseId: string): Promise<CourseTarget | null> {
  return toTeamTarget(await db.query.courses.findFirst({ where: { id: courseId } }));
}

/** Internal: the plan's goal was authorized. The written course a goal takes, for its run to wait on. */
export async function findGoalCourse(
  goalId: string,
): Promise<{ course: WrittenCourse; target: CourseTarget } | null> {
  const goal = await db.query.goals.findFirst({
    columns: { brandOpeningId: true, language: true },
    where: { id: goalId },
    with: {
      primaryCourse: {
        columns: { id: true, organizationId: true, userId: true, visibility: true },
      },
    },
  });

  const target: CourseTarget | null =
    toTeamTarget(goal?.primaryCourse) ??
    (goal?.brandOpeningId
      ? { id: goal.brandOpeningId, kind: "opening", language: goal.language }
      : null);

  const course = target && (await readWrittenCourse(target));
  return course ? { course, target } : null;
}
