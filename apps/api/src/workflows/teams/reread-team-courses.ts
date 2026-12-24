import { startOnce } from "../_shared/run-token";
import { rereadCourseWorkflow } from "./reread-course-workflow";
import { openChangedCoursesStep } from "./steps/point-steps";

/**
 * Each course is read in a run of its own, which may wait for room on the bill. False when the
 * company doesn't train its people.
 */
export async function rereadTeamCourses({
  workflowRunId,
  ...changed
}: Parameters<typeof openChangedCoursesStep>[0] & { workflowRunId: string }): Promise<boolean> {
  const courses = await openChangedCoursesStep(changed);

  await Promise.all(
    (courses ?? []).map((course) =>
      startOnce(rereadCourseWorkflow, [course], `teams-reread:${course.courseId}:${workflowRunId}`),
    ),
  );

  return courses !== null;
}
