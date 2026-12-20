import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import {
  type ImageAnalytics,
  createStepImage,
  createStepOptionPicture,
  listLessonImageStepsStep,
  listLessonOptionPicturesStep,
} from "./steps/lesson-image-steps";
import {
  markUnfinishedRedrawsStep,
  reopenRemovedPicturesStep,
} from "./steps/removed-picture-steps";

export type RedrawRemovedPicturesInput = {
  analytics: ImageAnalytics;
  lessonId: string;
  stepIds: string[];
};

/**
 * Draws again only the screens the sweep listed, once it holds the lesson's picture token, so it
 * never runs beside the lesson's own picture run. A screen is claimed here, not in the sweep, so a
 * run that never starts leaves it listed for the next day.
 */
export async function redrawRemovedPicturesWorkflow({
  analytics,
  lessonId,
  stepIds,
}: RedrawRemovedPicturesInput): Promise<{ claimed: number }> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const context = { contentScope: "shared" as const, traceId: workflowRunId, ...analytics };
  await waitForRunToken(`lesson-images:${lessonId}`);

  const claimed = new Set(await reopenRemovedPicturesStep(stepIds));

  if (claimed.size === 0) {
    return { claimed: 0 };
  }

  try {
    const [screens, options] = await Promise.all([
      listLessonImageStepsStep(lessonId),
      listLessonOptionPicturesStep(lessonId),
    ]);

    await settle("removedPictures", [
      ...screens
        .filter((stepId) => claimed.has(stepId))
        .map((stepId) => createStepImage({ analytics: context, stepId })),
      ...options
        .filter((option) => claimed.has(option.stepId))
        .map((option) => createStepOptionPicture({ analytics: context, ...option })),
    ]);
  } finally {
    await markUnfinishedRedrawsStep([...claimed]);
  }

  return { claimed: claimed.size };
}
