import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { parseStoredLessonSpec } from "../lessons/_utils/stored-lesson-spec";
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
          organizationId: true,
          ownerId: true,
          spec: true,
          stage: true,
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
    stage: lesson.stage,
    things: parseStoredLessonSpec(lesson.spec)?.curriculum?.things,
    ...toPrivateTo(lesson),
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

/** The look of each thing the lesson's pictures share: none on a lesson that isn't a school's. */
export async function listLessonLooks(lessonId: string): Promise<string[]> {
  const lesson = await prisma.lesson.findUnique({
    select: { spec: true },
    where: { id: lessonId, stage: { not: null } },
  });

  const things = parseStoredLessonSpec(lesson?.spec)?.curriculum?.things ?? [];
  return things.map(({ look }) => look);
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
    step,
  };
}

type PictureState = "checked" | "removed" | "unchecked";

/** A check ends by clearing what the picture owes; one that rejects it for good deletes it. */
async function getPictureState(picture: LibraryPicture): Promise<PictureState> {
  const asset = await prisma.mediaAsset.findUnique({
    select: { checkOwedAt: true },
    where: { id: picture.assetId },
  });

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
    const found = await getPictureState(picture);

    if (found === "checked") {
      await linkStepImage({ mediaAssetId: picture.assetId, step });
    }

    if (found === "removed") {
      await updatePictureScreens({ data: { pictureRemovedAt: new Date() }, step });
    }

    return found;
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
  const steps = await prisma.step.findMany({
    orderBy: { position: "asc" },
    select: {
      content: true,
      id: true,
      kind: true,
      optionPictures: { select: { optionId: true } },
      pictureRemovedAt: true,
      staged: true,
    },
    where: { lessonId, retiredAt: null },
  });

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
    prisma.stepOptionPicture.findUnique({
      select: { mediaAssetId: true },
      where: { stepId_optionId: { optionId, stepId } },
    }),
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
    await prisma.step.update({ data: { pictureRemovedAt: new Date() }, where: { id: stepId } });
    return { status: "failed" };
  }

  const { data: state, error } = await safeAsync(async () => {
    const found = await getPictureState(picture);

    if (found === "checked") {
      await prisma.stepOptionPicture.createMany({
        data: { mediaAssetId: picture.assetId, optionId, stepId },
        skipDuplicates: true,
      });
    }

    if (found === "removed") {
      await prisma.step.update({ data: { pictureRemovedAt: new Date() }, where: { id: stepId } });
    }

    return found;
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
