import { type Task } from "@/lib/types";
import { planLessonActivities } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import { listPlannerTemplates } from "@zoonk/core/library/activities/writer-templates";
import { publishedLesson } from "./published-lessons";
import {
  LESSON_ACTIVITY_PLAN_CRITERIA,
  checkLessonActivityPlan,
  scoreLessonActivityPlan,
} from "./scorer";
import {
  type LessonActivityPlanExpected,
  type LessonActivityPlanInput,
  TEST_CASES,
} from "./test-cases";

type LessonActivityPlanOutput = Awaited<ReturnType<typeof planLessonActivities>>["data"];

export const lessonActivityPlanTask: Task<
  LessonActivityPlanInput,
  LessonActivityPlanOutput,
  LessonActivityPlanExpected
> = {
  codeChecks: checkLessonActivityPlan,
  criteria: LESSON_ACTIVITY_PLAN_CRITERIA,
  description:
    "Pick which practice screens of a lesson planned before activities were common become the activity built for the skill, or none for a lesson about ideas",
  generate: async ({ lessonId, model, reasoning, useFallback }) => {
    const result = await planLessonActivities({
      ...publishedLesson(lessonId),
      activityTemplates: listPlannerTemplates(),
      model,
      reasoning,
      useFallback,
    });

    return { ...result, data: { ...result.data, practiceFit: result.trace } };
  },
  id: "lesson-activity-plan",
  name: "Lesson activity plan",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The writer follows the briefs; a staff approver reviews the fix",
    reason: "Decides what a shared lesson's learners do, once per lesson",
    waits: "A staff person drafting a batch of fixes",
  },
  score: scoreLessonActivityPlan,
  testCases: TEST_CASES,
};
