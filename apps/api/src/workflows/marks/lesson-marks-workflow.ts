import { type CallWait } from "@zoonk/ai/provider-options";
import { type PickedIcon } from "@zoonk/core/library/marks/lesson-icons";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { waitForRunToken } from "../_shared/run-token";
import { drawIcon } from "../icons/draw-icon";
import {
  claimLessonIconsStep,
  linkLessonIconsStep,
  pickLessonIconsStep,
  tagLessonMarksStep,
} from "./steps/lesson-marks-steps";

export type LessonMarksInput = { analytics?: ContentAnalytics; lessonId: string; wait?: CallWait };

export type LessonMarksResult = { drawn: number; failed: number; icons: number };

async function pickIcons({
  lessonId,
  ...input
}: Parameters<typeof pickLessonIconsStep>[0] & { lessonId: string }): Promise<PickedIcon[]> {
  try {
    return await pickLessonIconsStep(input);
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

  const context = { ...learner, contentScope: tagged.contentScope, traceId: workflowRunId };

  const picked = await pickIcons({ analytics: context, lessonId, requests: tagged.requests, wait });

  const newNames = picked.flatMap((icon) => (icon.iconId ? [] : [icon.need]));

  const claims =
    newNames.length > 0
      ? await claimLessonIconsStep({
          needs: newNames,
          readers: tagged.readers,
          runId: workflowRunId,
        })
      : [];

  const drawn = await Promise.all(
    claims.filter((claim) => claim.claimed).map((claim) => drawIcon({ analytics: context, claim })),
  );

  const claimedByOthers = claims.flatMap(({ claimed, iconId, need }) =>
    claimed ? [] : [{ iconId, name: need.name }],
  );

  await linkLessonIconsStep({
    lessonId,
    picked: [...picked.filter((icon) => icon.iconId), ...claimedByOthers, ...drawn],
  });

  return {
    drawn: drawn.filter((icon) => icon.iconId).length,
    failed: drawn.filter((icon) => !icon.iconId).length,
    icons: picked.length,
  };
}
