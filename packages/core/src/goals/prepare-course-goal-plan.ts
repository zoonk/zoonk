import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { isWholeCourse } from "../library/courses/whole-course";
import { toExamOutline } from "../library/curriculum/exam-curriculum-outline";
import { findExamSkillGraph } from "../library/curriculum/exam-skill-graph";
import { prunePlanNoticeGraph } from "../library/curriculum/prune-plan-notice-graph";
import { loadLearnerBlueprint } from "../library/exams/words/learner-exam";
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
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).first();

  const start = goal && isJsonObject(goal.details) ? readCourseStart(goal.details) : null;

  if (!goal || !start || !goal.primaryCourseId || unpinnedCourseSourceId(goal)) {
    return;
  }

  const [course, plan] = await Promise.all([
    prisma.orm.public.Course.where({ id: goal.primaryCourseId })
      .select(
        "audience",
        "format",
        "id",
        "instrument",
        "language",
        "model",
        "outlineStatus",
        "title",
        "userId",
        "visibility",
      )
      .first(),
    prisma.orm.public.Plan.where({ goalId }).first(),
  ]);

  if (!course || parsePlanGraph(plan?.graph).skills.length > 0) {
    return;
  }

  const { examBlueprintId, language } = goal;

  const [outline, exam, blueprint] = await Promise.all([
    loadCourseOutline({ courseId: course.id, userId: goal.userId }),
    examBlueprintId ? findExamSkillGraph({ examBlueprintId, language }) : null,
    examBlueprintId ? loadLearnerBlueprint({ examBlueprintId, language }) : null,
  ]);

  const examGraph = exam ? parsePlanGraph(exam.graph) : null;

  if (
    !plansFromCourseOutline({
      chapterId: start.chapterId,
      chapters: outline,
      courseFormat: course.format,
      courseId: course.id,
      examGraph,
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
    examGraph,
    startChapterId: start.chapterId,
  });

  if (graph.skills.length > 0 || exam) {
    const pruned = blueprint
      ? await prunePlanNoticeGraph({ graph, subjects: toExamOutline(blueprint).subjects })
      : { graph };

    await createGoalPath({ goalId, graph: pruned.graph, platform });

    if (course.instrument) {
      await runPlanSetupTask({ goalId, task: "placement" });
    }
  }
}
