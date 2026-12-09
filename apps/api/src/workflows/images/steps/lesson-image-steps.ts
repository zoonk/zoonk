import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  type OptionPictureTarget,
  type StepImageOutcome,
  createStepImage,
  createStepOptionPicture,
  listLessonImageSteps,
  listLessonOptionPictures,
  showCheckedStepImage,
} from "@zoonk/core/library/media/lesson-images";

export type ImageAnalytics = Parameters<typeof createStepImage>[0]["analytics"];

export async function listLessonImageStepsStep(lessonId: string): Promise<string[]> {
  "use step";

  return listLessonImageSteps({ lessonId });
}

/** One screen per step, so a failed image retries alone without redrawing the others. */
export async function createStepImageStep({
  analytics,
  stepId,
}: {
  analytics?: ImageAnalytics;
  stepId: string;
}): Promise<CourseContentWrite<StepImageOutcome>> {
  "use step";

  return collectCourseContentTags(() => createStepImage({ analytics, stepId }));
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

/** One picture option per step, so a failed picture retries alone. */
export async function createStepOptionPictureStep({
  analytics,
  optionId,
  stepId,
}: OptionPictureTarget & { analytics?: ImageAnalytics }): Promise<
  CourseContentWrite<StepImageOutcome>
> {
  "use step";

  return collectCourseContentTags(() => createStepOptionPicture({ analytics, optionId, stepId }));
}
