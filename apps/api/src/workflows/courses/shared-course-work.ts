import { type CourseOutlineNeed } from "@zoonk/core/library/curriculum/curriculum-scope";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce } from "../_shared/run-token";
import {
  courseDetailsWorkflow,
  courseIconWorkflow,
  getCourseDetailsToken,
} from "./course-details-workflow";
import { needsLegacyCourseDetailsStep } from "./steps/course-outline-steps";

type OutlinedCourse = Pick<CourseOutlineNeed, "courseId" | "scope"> & {
  analytics?: ContentAnalytics;
  forGuest?: boolean;
};

export async function startIconEarly(context: OutlinedCourse): Promise<void> {
  if (context.scope.ownerId || context.forGuest) {
    return;
  }

  await start(courseIconWorkflow, [{ analytics: context.analytics, courseId: context.courseId }]);
}

/** A guest's run also writes the new details of a course from before learning v2. */
export async function startSharedCourseWork(input: OutlinedCourse): Promise<void> {
  if (input.scope.ownerId) {
    return;
  }

  if (input.forGuest && !(await needsLegacyCourseDetailsStep(input.courseId))) {
    return;
  }

  await startOnce(
    courseDetailsWorkflow,
    [{ analytics: input.analytics, courseId: input.courseId }],
    getCourseDetailsToken(input.courseId),
  );
}
