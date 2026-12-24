import { startOnce } from "../_shared/run-token";
import { rereadCourseWorkflow } from "./reread-course-workflow";
import { openChangedCoursesStep } from "./steps/point-steps";

/**
 * A changed document of a company that trains its people: each course written from it is read against it again, in
 * a run of its own that may wait for room on the bill. False for any other company.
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
