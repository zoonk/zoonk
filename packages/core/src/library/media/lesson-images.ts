import "server-only";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { MAIN_SUBJECT } from "../../courses/_utils/saved-subjects";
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

function findStepForImage(stepId: string) {
  return db.query.steps.findFirst({
    where: { id: stepId },
    with: {
      lesson: {
        columns: {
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
        with: {
          homeChapter: {
            columns: { title: true },
            with: { homeCourse: { columns: { title: true }, with: { categories: MAIN_SUBJECT } } },
          },
        },
      },
    },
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
  const steps = await db.query.steps.findMany({
    columns: {
      content: true,
      id: true,
      kind: true,
      mediaAssetId: true,
      pictureRemovedAt: true,
      staged: true,
    },
    orderBy: { position: "asc" },
    where: { lessonId, retiredAt: { isNull: true } },
  });

  const pending = toPreparedSteps(steps).filter(
    (step) => !step.mediaAssetId && !step.pictureRemovedAt && getStepImageRequest(step),
  );

  return pending
    .filter((step) => findStepsSharingPicture({ step, steps: pending })[0]?.id === step.id)
    .map((step) => step.id);
}

/** What a lesson has its reader count, one of each. */
async function listCountedLooks(lessonId: string): Promise<string[]> {
  const steps = await db.query.steps.findMany({
    columns: { content: true, kind: true },
    where: { lessonId, retiredAt: { isNull: true } },
  });

  return steps
    .flatMap((step) => [getStepImageRequest(step), ...getOptionPictureRequests(step)])
    .flatMap((request) => request?.counted?.look ?? []);
}

/** The look of each thing code draws or the lesson's pictures share: none on a lesson that isn't a school's. */
export async function listLessonLooks(lessonId: string): Promise<string[]> {
  const lesson = await db.query.lessons.findFirst({
    columns: { spec: true },
    where: { id: lessonId, stage: { isNotNull: true } },
  });

  if (!lesson) {
    return [];
  }

  const things = parseStoredLessonSpec(lesson.spec)?.curriculum?.things ?? [];
  return [...things.map(({ look }) => look), ...(await listCountedLooks(lessonId))];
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
  const peers = await db.query.steps.findMany({
    columns: { content: true, id: true, kind: true },
    where: {
      lessonId: step.lessonId,
      mediaAssetId: { isNull: true },
      pictureRemovedAt: { isNull: true },
      version: step.version,
    },
  });

  await db
    .update(tables.steps)
    .set(data)
    .where(
      matching.steps({
        id: { in: findStepsSharingPicture({ step, steps: peers }).map((peer) => peer.id) },
        mediaAssetId: { isNull: true },
        pictureRemovedAt: { isNull: true },
      }),
    );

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
      counted: request.counted,
      numberedParts: request.parts,
      request: request.prompt,
      screenText: request.screenText,
      // Whoever can't read yet is never shown something to read.
      textAllowed: lesson.targetLanguage === null && lesson.stage !== "firstReaders",
    },
    step,
  };
}

type PictureState = "checked" | "removed" | "unchecked";

/** A check ends by clearing what the picture owes; one that rejects it for good deletes it. */
async function getPictureState(picture: LibraryPicture): Promise<PictureState> {
  const asset = await db.query.mediaAssets.findFirst({
    columns: { checkOwedAt: true },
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
  const steps = await db.query.steps.findMany({
    columns: { content: true, id: true, kind: true, pictureRemovedAt: true, staged: true },
    orderBy: { position: "asc" },
    where: { lessonId, retiredAt: { isNull: true } },
    with: { optionPictures: { columns: { optionId: true } } },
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
    db.query.stepOptionPictures.findFirst({
      columns: { mediaAssetId: true },
      where: { optionId, stepId },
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
      counted: request.counted,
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
    foundRow(
      await db
        .update(tables.steps)
        .set({ pictureRemovedAt: new Date() })
        .where(eq(tables.steps.id, stepId))
        .returning({ id: tables.steps.id }),
    );

    return { status: "failed" };
  }

  const { data: state, error } = await safeAsync(async () => {
    const found = await getPictureState(picture);

    if (found === "checked") {
      await db
        .insert(tables.stepOptionPictures)
        .values({ mediaAssetId: picture.assetId, optionId, stepId })
        .onConflictDoNothing();
    }

    if (found === "removed") {
      foundRow(
        await db
          .update(tables.steps)
          .set({ pictureRemovedAt: new Date() })
          .where(eq(tables.steps.id, stepId))
          .returning({ id: tables.steps.id }),
      );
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
