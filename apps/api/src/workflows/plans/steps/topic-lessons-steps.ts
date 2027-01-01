import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  listSkillsToOrder,
  saveSkillLessonOrder,
} from "@zoonk/core/library/curriculum/skill-lesson-order";
import { listExamTopicsToOrder } from "@zoonk/core/page-requests/exam-topics-to-order";
import { type ContentAnalytics } from "../../_shared/content-analytics";

export async function listSkillsToOrderStep(
  input: Parameters<typeof listSkillsToOrder>[0],
): Promise<string[]> {
  "use step";

  return listSkillsToOrder(input);
}

export async function listExamTopicsToOrderStep(courseId: string): Promise<string[]> {
  "use step";

  return listExamTopicsToOrder(courseId);
}

export async function orderSkillLessonsStep({
  wait,
  ...input
}: {
  analytics?: ContentAnalytics;
  skillId: string;
  wait: CallWait;
  workflowRunId: string;
}): Promise<void> {
  "use step";

  await saveSkillLessonOrder({ ...input, serviceTier: chooseServiceTier({ wait }) });
}
