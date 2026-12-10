import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { checkPicture } from "./check-picture";
import {
  type ImageAnalytics,
  createStepImageStep,
  createStepOptionPictureStep,
  listLessonImageStepsStep,
  listLessonOptionPicturesStep,
  showCheckedStepImageStep,
} from "./steps/lesson-image-steps";

export type LessonImagesInput = { lessonId: string; analytics?: ImageAnalytics };

export type LessonImagesResult = { failed: number; generated: number; reused: number };

type StepImageOutcome = Awaited<ReturnType<typeof createStepImageStep>>;
type DrawnPicture = { checked: boolean; outcome: StepImageOutcome };

function countOutcomes(outcomes: PromiseSettledResult<DrawnPicture>[]): LessonImagesResult {
  const statuses = outcomes.map((outcome) =>
    outcome.status === "fulfilled" ? outcome.value.outcome.status : "failed",
  );

  return {
    failed: statuses.filter((status) => status === "failed").length,
    generated: statuses.filter((status) => status === "generated").length,
    reused: statuses.filter((status) => status === "reused").length,
  };
}

/**
 * A numbered picture is shown only after its check, since its question is answered from it: the
 * learner waits for it rather than seeing a number on the wrong part. Its check failing to run
 * leaves it shown, as other pictures are.
 */
async function drawStepPicture({
  analytics,
  stepId,
}: {
  analytics: ImageAnalytics;
  stepId: string;
}): Promise<DrawnPicture> {
  const outcome = await createStepImageStep({ analytics, stepId });

  if (!("heldForCheck" in outcome && outcome.heldForCheck)) {
    return { checked: false, outcome };
  }

  const { mediaAssetId } = outcome;
  // oxlint-disable-next-line zoonk/no-silent-catch -- checkPicture reports the try that gives up; the daily sweep retries the others.
  await checkPicture({ analytics, assetId: mediaAssetId }).catch(() => null);
  await showCheckedStepImageStep({ mediaAssetId, stepId });

  return { checked: true, outcome };
}

export async function lessonImagesWorkflow({
  analytics,
  lessonId,
}: LessonImagesInput): Promise<LessonImagesResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const context = { contentScope: "shared" as const, traceId: workflowRunId, ...analytics };
  await waitForRunToken(`lesson-images:${lessonId}`);

  const [stepIds, options] = await Promise.all([
    listLessonImageStepsStep(lessonId),
    listLessonOptionPicturesStep(lessonId),
  ]);

  const outcomes = await settle("lessonPictures", [
    ...stepIds.map((stepId) => drawStepPicture({ analytics: context, stepId })),
    ...options.map(async (option) => ({
      checked: false,
      outcome: await createStepOptionPictureStep({ analytics: context, ...option }),
    })),
  ]);

  // oxlint-disable-next-line zoonk/no-silent-catch -- checkPicture reports the try that gives up; the daily sweep retries the others.
  await Promise.allSettled(
    outcomes.flatMap((settled) =>
      settled.status === "fulfilled" &&
      !settled.value.checked &&
      settled.value.outcome.status === "generated"
        ? [checkPicture({ analytics: context, assetId: settled.value.outcome.mediaAssetId })]
        : [],
    ),
  );

  return countOutcomes(outcomes);
}
