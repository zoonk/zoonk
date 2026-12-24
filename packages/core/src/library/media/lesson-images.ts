import "server-only";
import { and, found, prisma, related } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { toPreparedSteps } from "../lessons/lesson-versions";
import { toPrivateTo } from "../private-to";
import { type ImageAnalytics, type LibraryPicture } from "./_utils/draw-library-image";
import {
  findStepsSharingPicture,
  getOptionPictureRequests,
  getStepImageRequest,
} from "./_utils/step-image-request";

type PictureOutcome = { status: "generated" | "reused"; mediaAssetId: string };

export type StepImageOutcome = PictureOutcome | { status: "failed" | "none" };

async function findStepForImage(stepId: string) {
  const step = await prisma.orm.public.Step.where({ id: stepId })
    .include("lesson", (lesson) =>
      lesson
        .select(
          "id",
          "language",
          "organizationId",
          "ownerId",
          "targetLanguage",
          "title",
          "visibility",
        )
        .include("homeChapter", (chapter) =>
          chapter.select("title").include("homeCourse", (course) =>
            course.select("title").include("categories", (categories) =>
              categories
                .orderBy((row) => row.createdAt.asc())
                .limit(1)
                .select("category"),
            ),
          ),
        ),
    )
    .first();

  return step && { ...step, lesson: related(step.lesson) };
}

type StepForImage = NonNullable<Awaited<ReturnType<typeof findStepForImage>>>;

function getLessonPictureScope(lesson: StepForImage["lesson"]) {
  const chapter = lesson.homeChapter;

  return {
    category: chapter?.homeCourse?.categories[0]?.category ?? null,
    context: [chapter?.homeCourse?.title, chapter?.title, lesson.title].filter(Boolean).join(" › "),
    language: lesson.language,
    ...toPrivateTo(lesson),
  };
}

function toOutcome(picture: LibraryPicture): PictureOutcome {
  return { mediaAssetId: picture.assetId, status: picture.drawn ? "generated" : "reused" };
}

export async function listLessonImageSteps({ lessonId }: { lessonId: string }): Promise<string[]> {
  const steps = await prisma.orm.public.Step.where({ lessonId, retiredAt: null })
    .orderBy((step) => step.position.asc())
    .select("content", "id", "kind", "mediaAssetId", "pictureRemovedAt", "staged")
    .all();

  const pending = toPreparedSteps(steps).filter(
    (step) => !step.mediaAssetId && !step.pictureRemovedAt && getStepImageRequest(step),
  );

  return pending
    .filter((step) => findStepsSharingPicture({ step, steps: pending })[0]?.id === step.id)
    .map((step) => step.id);
}

/**
 * Updates every screen of the step's own version that asks for its picture and has none yet, so a
 * job queued before a regeneration finishes the version it was for and never fills the new one. A
 * screen whose picture was taken out waits for the daily sweep to draw it again.
 */
async function updatePictureScreens({
  data,
  step,
}: {
  data: { mediaAssetId: string; pictureAvailableAt: Date } | { pictureRemovedAt: Date };
  step: StepForImage;
}): Promise<void> {
  const peers = await prisma.orm.public.Step.where({
    lessonId: step.lessonId,
    mediaAssetId: null,
    pictureRemovedAt: null,
    version: step.version,
  })
    .select("content", "id", "kind")
    .all();

  await prisma.orm.public.Step.where((stepRow) =>
    and(
      stepRow.id.in(findStepsSharingPicture({ step, steps: peers }).map((peer) => peer.id)),
      stepRow.mediaAssetId.isNull(),
      stepRow.pictureRemovedAt.isNull(),
    ),
  ).updateAndCount(data);

  revalidateCourseContent([getLibraryLessonCacheTag(step.lessonId)]);
}

function linkStepImage({ mediaAssetId, step }: { mediaAssetId: string; step: StepForImage }) {
  return updatePictureScreens({ data: { mediaAssetId, pictureAvailableAt: new Date() }, step });
}

/** Internal workflow bridge, not an app authorization boundary. */
export async function planStepImage({
  analytics,
  stepId,
}: {
  analytics?: ImageAnalytics;
  stepId: string;
}) {
  const step = await findStepForImage(stepId);

  const request =
    step && !step.mediaAssetId && !step.pictureRemovedAt ? getStepImageRequest(step) : null;

  if (!step || !request) {
    return null;
  }

  const { lesson } = step;

  return {
    input: {
      ...getLessonPictureScope(lesson),
      alt: request.alt,
      analytics,
      numberedParts: request.parts,
      request: request.prompt,
      screenText: request.screenText,
      textAllowed: lesson.targetLanguage === null,
    },
    step,
  };
}

type PictureState = "checked" | "removed" | "unchecked";

/** A check ends by clearing what the picture owes; one that rejects it for good deletes it. */
async function getPictureState(picture: LibraryPicture): Promise<PictureState> {
  const asset = await prisma.orm.public.MediaAsset.where({ id: picture.assetId })
    .select("checkOwedAt")
    .first();

  if (!asset) {
    return "removed";
  }

  return asset.checkOwedAt ? "unchecked" : "checked";
}

/**
 * Shows a picture only once it passed its check, so no learner sees one it rejects. One that
 * couldn't be drawn or was taken out of use marks the step's screens, so they stop waiting for it
 * and the daily sweep draws it again; one whose check couldn't end is left for the lesson's next run.
 */
export async function finishStepImage({
  plan: { step },
  picture,
}: {
  plan: NonNullable<Awaited<ReturnType<typeof planStepImage>>>;
  picture: LibraryPicture | null;
}): Promise<StepImageOutcome> {
  if (!picture) {
    await updatePictureScreens({ data: { pictureRemovedAt: new Date() }, step });
    return { status: "failed" };
  }

  const { data: state, error } = await safeAsync(async () => {
    const pictureState = await getPictureState(picture);

    if (pictureState === "checked") {
      await linkStepImage({ mediaAssetId: picture.assetId, step });
    }

    if (pictureState === "removed") {
      await updatePictureScreens({ data: { pictureRemovedAt: new Date() }, step });
    }

    return pictureState;
  });

  if (error) {
    reportFailure("Lesson picture could not be saved", { error, key: "linkStep" });
  }

  return error || state === "unchecked" ? { status: "failed" } : toOutcome(picture);
}

export type OptionPictureTarget = { choice?: boolean; optionId: string; stepId: string };

export async function listLessonOptionPictures({
  lessonId,
}: {
  lessonId: string;
}): Promise<OptionPictureTarget[]> {
  const steps = await prisma.orm.public.Step.where({ lessonId, retiredAt: null })
    .orderBy((step) => step.position.asc())
    .select("content", "id", "kind", "pictureRemovedAt", "staged")
    .include("optionPictures", (optionPictures) => optionPictures.select("optionId"))
    .all();

  return toPreparedSteps(steps).flatMap((step) => {
    if (step.pictureRemovedAt) {
      return [];
    }

    const drawn = new Set(step.optionPictures.map((picture) => picture.optionId));

    return getOptionPictureRequests(step)
      .filter((request) => !drawn.has(request.optionId))
      .map((request) => ({
        choice: step.kind === "check",
        optionId: request.optionId,
        stepId: step.id,
      }));
  });
}

/** Internal workflow bridge, not an app authorization boundary. */
export async function planStepOptionPicture({
  analytics,
  optionId,
  stepId,
}: OptionPictureTarget & { analytics?: ImageAnalytics }) {
  const [step, existing] = await Promise.all([
    findStepForImage(stepId),
    prisma.orm.public.StepOptionPicture.where({ optionId, stepId }).select("mediaAssetId").first(),
  ]);

  const request = step
    ? getOptionPictureRequests(step).find((item) => item.optionId === optionId)
    : null;

  if (!step || step.pictureRemovedAt || !request || existing) {
    return null;
  }

  const { lesson } = step;

  return {
    choice: step.kind === "check",
    input: {
      ...getLessonPictureScope(lesson),
      alt: request.alt,
      analytics,
      canvas: "square" as const,
      ...(step.kind === "check" &&
        step.pictureRedraws > 0 && { redraw: `${step.id}:${step.pictureRedraws}` }),
      request: request.prompt,
      screenText: request.screenText,
      textAllowed: false,
    },
    lessonId: lesson.id,
    optionId,
    stepId,
  };
}

export async function finishStepOptionPicture({
  plan: { choice, optionId, stepId, lessonId },
  picture,
}: {
  plan: NonNullable<Awaited<ReturnType<typeof planStepOptionPicture>>>;
  picture: LibraryPicture | null;
}): Promise<StepImageOutcome> {
  if (choice) {
    return picture ? toOutcome(picture) : { status: "failed" };
  }

  if (!picture) {
    await found(
      prisma.orm.public.Step.where({ id: stepId }).updateAll({ pictureRemovedAt: new Date() }),
    );

    return { status: "failed" };
  }

  const { data: state, error } = await safeAsync(async () => {
    const pictureState = await getPictureState(picture);

    if (pictureState === "checked") {
      await prisma.orm.public.StepOptionPicture.createAndCount(
        [{ mediaAssetId: picture.assetId, optionId, stepId }],
        { onConflict: "skip" },
      );
    }

    if (pictureState === "removed") {
      await found(
        prisma.orm.public.Step.where({ id: stepId }).updateAll({ pictureRemovedAt: new Date() }),
      );
    }

    return pictureState;
  });

  if (error) {
    reportFailure("Lesson picture could not be saved", { error, key: "linkOption" });
  }

  if (error || state === "unchecked") {
    return { status: "failed" };
  }

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);

  return toOutcome(picture);
}
