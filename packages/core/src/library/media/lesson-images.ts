import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { toPreparedSteps } from "../lessons/lesson-versions";
import { type ImageAnalytics, type LibraryPicture } from "./_utils/draw-library-image";
import {
  findStepsSharingPicture,
  getOptionPictureRequests,
  getStepImageRequest,
} from "./_utils/step-image-request";

/** `heldForCheck`: the picture isn't shown yet, since its question is answered from it. */
type PictureOutcome = {
  status: "generated" | "reused";
  mediaAssetId: string;
  heldForCheck?: boolean;
};

export type StepImageOutcome = PictureOutcome | { status: "failed" | "none" };

const categorySelect = {
  orderBy: { createdAt: "asc" },
  select: { category: true },
  take: 1,
} as const;

function findStepForImage(stepId: string) {
  return prisma.step.findUnique({
    include: {
      lesson: {
        select: {
          homeChapter: {
            select: {
              homeCourse: { select: { categories: categorySelect, title: true } },
              title: true,
            },
          },
          id: true,
          language: true,
          ownerId: true,
          targetLanguage: true,
          title: true,
          visibility: true,
        },
      },
    },
    where: { id: stepId },
  });
}

type StepForImage = NonNullable<Awaited<ReturnType<typeof findStepForImage>>>;

function getLessonPictureScope(lesson: StepForImage["lesson"]) {
  const chapter = lesson.homeChapter;

  return {
    category: chapter?.homeCourse?.categories[0]?.category ?? null,
    context: [chapter?.homeCourse?.title, chapter?.title, lesson.title].filter(Boolean).join(" › "),
    language: lesson.language,
    ownerId: lesson.visibility === "private" ? lesson.ownerId : null,
  };
}

function toOutcome(picture: LibraryPicture): PictureOutcome {
  return { mediaAssetId: picture.assetId, status: picture.drawn ? "generated" : "reused" };
}

export async function listLessonImageSteps({ lessonId }: { lessonId: string }): Promise<string[]> {
  const steps = await prisma.step.findMany({
    orderBy: { position: "asc" },
    select: {
      content: true,
      id: true,
      kind: true,
      mediaAssetId: true,
      pictureRemovedAt: true,
      staged: true,
    },
    where: { lessonId, retiredAt: null },
  });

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
 * screen whose picture was taken out stays without one.
 */
async function updatePictureScreens({
  data,
  step,
}: {
  data: { mediaAssetId: string; pictureAvailableAt: Date } | { pictureRemovedAt: Date };
  step: StepForImage;
}): Promise<void> {
  const peers = await prisma.step.findMany({
    select: { content: true, id: true, kind: true },
    where: {
      lessonId: step.lessonId,
      mediaAssetId: null,
      pictureRemovedAt: null,
      version: step.version,
    },
  });

  await prisma.step.updateMany({
    data,
    where: {
      id: { in: findStepsSharingPicture({ step, steps: peers }).map((peer) => peer.id) },
      mediaAssetId: null,
      pictureRemovedAt: null,
    },
  });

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
    numbered: Boolean(request.parts),
    step,
  };
}

export async function finishStepImage({
  plan: { step, numbered },
  picture,
}: {
  plan: NonNullable<Awaited<ReturnType<typeof planStepImage>>>;
  picture: LibraryPicture | null;
}): Promise<StepImageOutcome> {
  if (!picture) {
    return { status: "failed" };
  }

  if (numbered) {
    return { ...toOutcome(picture), heldForCheck: true };
  }

  const { error } = await safeAsync(() => linkStepImage({ mediaAssetId: picture.assetId, step }));

  if (error) {
    reportFailure("Lesson picture could not be saved", { error, key: "linkStep" });
    return { status: "failed" };
  }

  return toOutcome(picture);
}

/**
 * Internal workflow bridge: shows a numbered picture held for its check, which kept it or replaced
 * it with a redraw. One its check took out of use leaves the step's screens without a picture.
 */
export async function showCheckedStepImage({
  mediaAssetId,
  stepId,
}: {
  mediaAssetId: string;
  stepId: string;
}): Promise<void> {
  const [step, asset] = await Promise.all([
    findStepForImage(stepId),
    prisma.mediaAsset.findUnique({ select: { id: true }, where: { id: mediaAssetId } }),
  ]);

  if (!step) {
    return;
  }

  await (asset
    ? linkStepImage({ mediaAssetId, step })
    : updatePictureScreens({ data: { pictureRemovedAt: new Date() }, step }));
}

export type OptionPictureTarget = { optionId: string; stepId: string };

export async function listLessonOptionPictures({
  lessonId,
}: {
  lessonId: string;
}): Promise<OptionPictureTarget[]> {
  const steps = await prisma.step.findMany({
    orderBy: { position: "asc" },
    select: {
      content: true,
      id: true,
      kind: true,
      optionPictures: { select: { optionId: true } },
      staged: true,
    },
    where: { lessonId, retiredAt: null },
  });

  return toPreparedSteps(steps).flatMap((step) => {
    const drawn = new Set(step.optionPictures.map((picture) => picture.optionId));

    return getOptionPictureRequests(step)
      .filter((request) => !drawn.has(request.optionId))
      .map((request) => ({ optionId: request.optionId, stepId: step.id }));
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
    prisma.stepOptionPicture.findUnique({
      select: { mediaAssetId: true },
      where: { stepId_optionId: { optionId, stepId } },
    }),
  ]);

  const request = step
    ? getOptionPictureRequests(step).find((item) => item.optionId === optionId)
    : null;

  if (!step || !request || existing) {
    return null;
  }

  const { lesson } = step;

  return {
    input: {
      ...getLessonPictureScope(lesson),
      alt: request.alt,
      analytics,
      canvas: "square" as const,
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
  plan: { optionId, stepId, lessonId },
  picture,
}: {
  plan: NonNullable<Awaited<ReturnType<typeof planStepOptionPicture>>>;
  picture: LibraryPicture | null;
}): Promise<StepImageOutcome> {
  if (!picture) {
    return { status: "failed" };
  }

  const { error } = await safeAsync(() =>
    prisma.stepOptionPicture.createMany({
      data: { mediaAssetId: picture.assetId, optionId, stepId },
      skipDuplicates: true,
    }),
  );

  if (error) {
    reportFailure("Lesson picture could not be saved", { error, key: "linkOption" });
    return { status: "failed" };
  }

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);

  return toOutcome(picture);
}
