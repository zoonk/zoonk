import { revalidateCourseContent } from "@zoonk/core/cache/revalidate-course-content";
import { SCHOOL_LIBRARY_CACHE_TAG } from "@zoonk/core/cache/tags";
import { linkHeardPictures } from "@zoonk/core/library/items/heard-lesson";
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
import {
  checkPictureChoices,
  releasePictureChoices,
} from "@zoonk/core/library/media/picture-choices";
import { reportFromWorkflow, settle } from "../../_shared/workflow-report";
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
export async function drawCheckedPicture(input: Parameters<typeof drawPicture>[0]) {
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

async function createStepOptionPicture(
  input: Parameters<typeof planStepOptionPicture>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepOptionPictureStep(input);

  return plan
    ? finishStepOptionPictureStep({ picture: await drawCheckedPicture(plan.input), plan })
    : { status: "none" };
}

/** What a lesson's questions show when they're asked without it. */
export async function linkHeardPicturesStep(lessonId: string): Promise<void> {
  "use step";

  if (await linkHeardPictures(lessonId)) {
    revalidateCourseContent([SCHOOL_LIBRARY_CACHE_TAG]);
  }
}

async function checkChoicesStep(input: Parameters<typeof checkPictureChoices>[0]) {
  "use step";
  return checkPictureChoices(input);
}

async function releaseChoicesStep(input: Parameters<typeof releasePictureChoices>[0]) {
  "use step";
  return releasePictureChoices(input);
}

async function drawChoices(
  stepId: string,
  options: OptionPictureTarget[],
  analytics: ImageAnalytics,
): Promise<StepImageOutcome[]> {
  const results = await settle(
    "pictureChoices",
    options.map((option) => createStepOptionPicture({ ...option, analytics })),
  );

  const links = results.flatMap((result, index) => {
    const option = options[index];

    return option && result.status === "fulfilled" && "mediaAssetId" in result.value
      ? [{ mediaAssetId: result.value.mediaAssetId, optionId: option.optionId }]
      : [];
  });

  const review =
    links.length === options.length
      ? await checkChoicesStep({ analytics, links, stepId }).catch(async (error: unknown) => {
          await reportFromWorkflow("Checking picture choices failed", { error });
          return null;
        })
      : null;

  const passed = await releaseChoicesStep({ review, stepId });

  return results.map((result) =>
    passed && result.status === "fulfilled" ? result.value : { status: "failed" },
  );
}

export function createOptionPictures(options: OptionPictureTarget[], analytics: ImageAnalytics) {
  const sets = Map.groupBy(
    options.filter((option) => option.choice),
    (option) => option.stepId,
  );

  return [
    ...options
      .filter((option) => !option.choice)
      .map((option) => createStepOptionPicture({ ...option, analytics })),
    ...Array.from(sets, ([stepId, choices]) => drawChoices(stepId, choices, analytics)),
  ];
}
