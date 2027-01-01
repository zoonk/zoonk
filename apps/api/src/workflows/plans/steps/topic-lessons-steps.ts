import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  listSkillsToOrder,
  saveSkillLessonOrder,
} from "@zoonk/core/library/curriculum/skill-lesson-order";
import { type ContentAnalytics } from "../../_shared/content-analytics";

export async function listSkillsToOrderStep(
  input: Parameters<typeof listSkillsToOrder>[0],
): Promise<string[]> {
  "use step";

  return listSkillsToOrder(input);
}

export async function orderSkillLessonsStep({
  wait,
  ...input
}: {
  analytics?: ContentAnalytics;
  skillId: string;
  wait: CallWait;
  workflowRunId: string;
}): Promise<CourseContentWrite<void>> {
  "use step";

  return collectCourseContentTags(() =>
    saveSkillLessonOrder({ ...input, serviceTier: chooseServiceTier({ wait }) }),
  );
}
