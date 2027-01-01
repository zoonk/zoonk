import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { drawLooks } from "../icons/draw-looks";
import { listCountedLooksStep } from "../icons/steps/look-icon-steps";
import {
  type ImageAnalytics,
  createOptionPictures,
  createStepImage,
  linkHeardPicturesStep,
  listLessonImageStepsStep,
  listLessonOptionPicturesStep,
} from "./steps/lesson-image-steps";

export type LessonImagesInput = { lessonId: string; analytics?: ImageAnalytics };

export type LessonImagesResult = { failed: number; generated: number; reused: number };

type StepImageOutcome = Awaited<ReturnType<typeof createStepImage>>;

function countOutcomes(
  outcomes: PromiseSettledResult<StepImageOutcome | StepImageOutcome[]>[],
): LessonImagesResult {
  const statuses = outcomes.flatMap((outcome) =>
    outcome.status === "fulfilled" ? [outcome.value].flat().map((item) => item.status) : "failed",
  );

  return {
    failed: statuses.filter((status) => status === "failed").length,
    generated: statuses.filter((status) => status === "generated").length,
    reused: statuses.filter((status) => status === "reused").length,
  };
}

export async function lessonImagesWorkflow({
  analytics,
  lessonId,
}: LessonImagesInput): Promise<LessonImagesResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const context = { contentScope: "shared" as const, traceId: workflowRunId, ...analytics };
  await waitForRunToken(`lesson-images:${lessonId}`);

  const [stepIds, options, looks] = await Promise.all([
    listLessonImageStepsStep(lessonId),
    listLessonOptionPicturesStep(lessonId),
    listCountedLooksStep(lessonId),
  ]);

  // Things to count are drawn from their icon, so it comes first.
  await drawLooks({ analytics: context, needs: looks, runId: workflowRunId });

  const outcomes = await settle("lessonPictures", [
    ...stepIds.map((stepId) => createStepImage({ analytics: context, stepId })),
    ...createOptionPictures(options, context),
  ]);

  await linkHeardPicturesStep(lessonId);
  return countOutcomes(outcomes);
}
