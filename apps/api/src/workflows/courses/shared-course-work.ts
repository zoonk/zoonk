import { type CourseOutlineNeed } from "@zoonk/core/library/curriculum/curriculum-scope";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce } from "../_shared/run-token";
import { getSkillLevelsToken, skillLevelsWorkflow } from "../language/skill-levels-workflow";
import {
  courseDetailsWorkflow,
  courseIconWorkflow,
  getCourseDetailsToken,
} from "./course-details-workflow";
import {
  listUntaggedCourseSkillsStep,
  needsLegacyCourseDetailsStep,
} from "./steps/course-outline-steps";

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

/** A plan made from a language course's outline reads its skills' levels, so they're ready first. */
export async function tagCourseSkills(courseId: string): Promise<void> {
  const skillIds = await listUntaggedCourseSkillsStep(courseId);

  if (skillIds.length > 0) {
    await startOnce(
      skillLevelsWorkflow,
      [{ skillIds, wait: "later" }],
      getSkillLevelsToken(courseId),
    );
  }
}
