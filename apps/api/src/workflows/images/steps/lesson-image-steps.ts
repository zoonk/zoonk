import {
  type OptionPictureTarget,
  type StepImageOutcome,
  finishStepImage,
  finishStepOptionPicture,
  listLessonImageSteps,
  listLessonOptionPictures,
  planStepImage,
  planStepOptionPicture,
  showCheckedStepImage,
} from "@zoonk/core/library/media/lesson-images";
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

export async function createStepImageStep(
  input: Parameters<typeof planStepImage>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepImageStep(input);

  return plan
    ? finishStepImageStep({ picture: await drawPicture(plan.input), plan })
    : { status: "none" };
}

export async function showCheckedStepImageStep(input: {
  mediaAssetId: string;
  stepId: string;
}): Promise<void> {
  "use step";

  return showCheckedStepImage(input);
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

export async function createStepOptionPictureStep(
  input: Parameters<typeof planStepOptionPicture>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepOptionPictureStep(input);

  return plan
    ? finishStepOptionPictureStep({ picture: await drawPicture(plan.input), plan })
    : { status: "none" };
}
