import {
  type OptionPictureTarget,
  type StepImageOutcome,
  finishStepImage,
  finishStepOptionPicture,
  listLessonImageSteps,
  listLessonOptionPictures,
  planStepImage,
  planStepOptionPicture,
} from "@zoonk/core/library/media/lesson-images";
import { reportFromWorkflow } from "../../_shared/workflow-report";
import { checkPicture } from "../check-picture";
import { drawPicture } from "../library-image";

export type ImageAnalytics = Parameters<typeof planStepImage>[0]["analytics"];

export async function listLessonImageStepsStep(lessonId: string): Promise<string[]> {
  "use step";

  return listLessonImageSteps({ lessonId });
}

async function planStepImageStep(input: Parameters<typeof planStepImage>[0]) {
  "use step";
  return planStepImage(input);
}

async function finishStepImageStep(input: Parameters<typeof finishStepImage>[0]) {
  "use step";
  return finishStepImage(input);
}

/** A picture whose check can't run isn't shown: the daily sweep checks it again for the lesson's next run. */
async function drawCheckedPicture(input: Parameters<typeof drawPicture>[0]) {
  const picture = await drawPicture(input);

  if (picture) {
    await checkPicture({ analytics: input.analytics, assetId: picture.assetId }).catch(
      (error: unknown) => reportFromWorkflow("Checking a lesson's picture failed", { error }),
    );
  }

  return picture;
}

export async function createStepImage(
  input: Parameters<typeof planStepImage>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepImageStep(input);

  return plan
    ? finishStepImageStep({ picture: await drawCheckedPicture(plan.input), plan })
    : { status: "none" };
}

export async function listLessonOptionPicturesStep(
  lessonId: string,
): Promise<OptionPictureTarget[]> {
  "use step";

  return listLessonOptionPictures({ lessonId });
}

async function planStepOptionPictureStep(input: Parameters<typeof planStepOptionPicture>[0]) {
  "use step";
  return planStepOptionPicture(input);
}

async function finishStepOptionPictureStep(input: Parameters<typeof finishStepOptionPicture>[0]) {
  "use step";
  return finishStepOptionPicture(input);
}

export async function createStepOptionPicture(
  input: Parameters<typeof planStepOptionPicture>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepOptionPictureStep(input);

  return plan
    ? finishStepOptionPictureStep({ picture: await drawCheckedPicture(plan.input), plan })
    : { status: "none" };
}
