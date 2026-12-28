import { type CallWait } from "@zoonk/ai/provider-options";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { orderSkillLessonsStep } from "./steps/topic-lessons-steps";

export function getSkillLessonOrderToken(skillId: string): string {
  return `skill-lesson-order:${skillId}`;
}

/** Orders one shared topic's lessons, for every plan that waits for this run. */
export async function skillLessonOrderWorkflow(input: {
  analytics?: ContentAnalytics;
  skillId: string;
  wait: CallWait;
}): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  await orderSkillLessonsStep({ ...input, workflowRunId });
}
