import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { startOnce } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { rereadCourseWorkflow } from "./reread-course-workflow";
import { listOwedCoursesStep, openChangedCoursesStep } from "./steps/point-steps";

/** Each in a run of its own. `ask` names what it's read again for. */
async function rereadCourses(courses: readonly PointCourse[], ask: string): Promise<void> {
  await settle(
    "teamsRereading",
    courses.map((course) =>
      startOnce(rereadCourseWorkflow, [course], `teams-reread:${course.courseId}:${ask}`),
    ),
  );
}

/** False when the company doesn't train its people. */
export async function rereadTeamCourses({
  workflowRunId,
  ...changed
}: Parameters<typeof openChangedCoursesStep>[0] & { workflowRunId: string }): Promise<boolean> {
  const courses = await openChangedCoursesStep(changed);
  await rereadCourses(courses ?? [], workflowRunId);
  return courses !== null;
}

/** Once a day, what nobody could look at before. */
export async function rereadOwedCourses(organizationId: string): Promise<void> {
  await rereadCourses(await listOwedCoursesStep(organizationId), "day");
}
