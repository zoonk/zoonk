import "server-only";
import { db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { isWholeCourse } from "../library/courses/whole-course";
import { createGoalPath } from "../plans/create-goal-plan";
import { parsePlanGraph } from "../plans/path/plan-state";
import { runPlanSetupTask } from "../plans/plan-setup";
import { loadCourseOutline, plansFromCourseOutline } from "./_utils/course-outline";
import { toCoursePlanGraph } from "./_utils/course-plan-graph";
import { readCourseStart, unpinnedCourseSourceId } from "./course-start-details";

/** Workflow bridge: the goal must come from the learner's authorized run. */
export async function prepareCourseGoalPlan({
  goalId,
  platform = null,
}: {
  goalId: string;
  platform?: AnalyticsPlatform | null;
}): Promise<void> {
  const goal = await db.query.goals.findFirst({ where: { id: goalId } });

  const start = goal && isJsonObject(goal.details) ? readCourseStart(goal.details) : null;

  if (!goal || !start || !goal.primaryCourseId || unpinnedCourseSourceId(goal)) {
    return;
  }

  const [course, plan] = await Promise.all([
    db.query.courses.findFirst({
      columns: { landingPage: false },
      where: { id: goal.primaryCourseId },
    }),
    db.query.plans.findFirst({ where: { goalId } }),
  ]);

  if (!course || parsePlanGraph(plan?.graph).skills.length > 0) {
    return;
  }

  const outline = await loadCourseOutline({ courseId: course.id, userId: goal.userId });

  if (
    !plansFromCourseOutline({
      chapterId: start.chapterId,
      chapters: outline,
      isWhole: isWholeCourse(course),
      outlineStatus: course.outlineStatus,
    })
  ) {
    return;
  }

  const graph = toCoursePlanGraph({
    chapters: outline,
    course,
    endChapterId: start.endChapterId,
    startChapterId: start.chapterId,
  });

  if (graph.skills.length > 0) {
    await createGoalPath({ goalId, graph, platform });

    if (course.instrument) {
      await runPlanSetupTask({ goalId, task: "placement" });
    }
  }
}
