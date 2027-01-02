import { type CallWait } from "@zoonk/ai/provider-options";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { waitForRunToken } from "../_shared/run-token";
import { findOrDrawIcons } from "./find-or-draw-icons";
import { linkLessonIconsStep, tagLessonMarksStep } from "./steps/lesson-marks-steps";

export type LessonMarksInput = { analytics?: ContentAnalytics; lessonId: string; wait?: CallWait };

export type LessonMarksResult = { drawn: number; failed: number; icons: number };

async function getIcons({
  lessonId,
  ...input
}: Parameters<typeof findOrDrawIcons>[0] & { lessonId: string }) {
  try {
    return await findOrDrawIcons(input);
  } catch (error) {
    await linkLessonIconsStep({ lessonId, picked: [] });
    throw error;
  }
}

export async function lessonMarksWorkflow({
  analytics,
  lessonId,
  wait,
}: LessonMarksInput): Promise<LessonMarksResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  const learner = {
    distinctId: analytics?.distinctId,
    goalId: analytics?.goalId,
    holdId: analytics?.holdId,
    schoolId: analytics?.schoolId,
    writingId: analytics?.writingId,
  };

  await waitForRunToken(`lesson-marks:${lessonId}`);

  const tagged = await tagLessonMarksStep({
    analytics: { ...learner, traceId: workflowRunId },
    lessonId,
    wait,
  });

  if (!tagged || tagged.requests.length === 0) {
    return { drawn: 0, failed: 0, icons: 0 };
  }

  const { contentScope, readers, requests } = tagged;

  const { drawn, failed, icons } = await getIcons({
    analytics: { ...learner, contentScope, traceId: workflowRunId },
    lessonId,
    readers,
    requests,
    runId: workflowRunId,
    wait,
  });

  await linkLessonIconsStep({ lessonId, picked: icons });

  return { drawn, failed, icons: icons.length };
}
