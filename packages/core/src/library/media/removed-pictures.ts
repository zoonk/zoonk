import "server-only";
import { type Filter, and, prisma, related } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type ImageScope, getImageScope } from "../lessons/image-scope";
import { getOptionPictureRequests, getStepImageRequest } from "./_utils/step-image-request";

/**
 * A picture whose drawings all failed their check is drawn again from a fresh plan, a day apart, at
 * most this many times. Most losses are a drawing that came out wrong by chance, which a later try
 * gets right; one that keeps failing isn't paid for again. A picture staff took off has none left.
 */
export const PICTURE_REDRAWS = 2;

const SCREENS_PER_SWEEP = 100;

export type RemovedPictures = {
  contentScope: NonNullable<ImageScope>;
  lessonId: string;
  stepIds: string[];
};

/**
 * A day after its removal no learner's lesson still waits for the picture, so drawing it again can
 * only add it to a screen that shows its description, never hold a lesson back. A lesson with a
 * staged version or set aside gets its pictures from its next version instead.
 */
function owesRedraw(now: Date): Filter<"Step"> {
  return (step) =>
    and(
      step.lesson.some((lesson) =>
        and(lesson.setAsideAt.isNull(), lesson.steps.none({ staged: true })),
      ),
      step.pictureRedraws.lt(PICTURE_REDRAWS),
      step.pictureRemovedAt.lt(new Date(now.getTime() - MS_PER_DAY)),
      step.retiredAt.isNull(),
      step.staged.eq(false),
    );
}

/**
 * Internal bridge for the daily sweep: published screens whose picture was taken out, by lesson. It
 * writes nothing, so a lesson whose redraw never starts is listed again the next day.
 */
export async function listRemovedPictures(now = new Date()): Promise<RemovedPictures[]> {
  const steps = await prisma.orm.public.Step.where(owesRedraw(now))
    .orderBy((row) => row.pictureRemovedAt.asc())
    .limit(SCREENS_PER_SWEEP)
    .select("id")
    .include("lesson", (lesson) =>
      lesson.select("id", "visibility").include("owner", (owner) => owner.select("isAnonymous")),
    )
    .all();

  const lessons = new Map<string, RemovedPictures>();

  steps.forEach(({ id, lesson: removedFrom }) => {
    const lesson = related(removedFrom);
    const contentScope = getImageScope(lesson);
    const listed = lessons.get(lesson.id);

    if (listed) {
      listed.stepIds.push(id);
    } else if (contentScope) {
      lessons.set(lesson.id, { contentScope, lessonId: lesson.id, stepIds: [id] });
    }
  });

  return [...lessons.values()];
}

/**
 * Internal workflow bridge: claims each listed screen that still owes a redraw, clearing its mark so
 * the lesson's picture steps draw it, and counts the try. Two runs never both claim a screen.
 */
export async function reopenRemovedPictures({
  now = new Date(),
  stepIds,
}: {
  now?: Date;
  stepIds: readonly string[];
}): Promise<string[]> {
  const claimed = await Promise.all(
    stepIds.map(async (id) => {
      const count = await prisma.orm.public.Step.where(owesRedraw(now))
        .where({ id })
        .updateAndCount((current, { fns }) => ({
          pictureRedraws: fns.add(current.pictureRedraws, 1),
          pictureRemovedAt: null,
        }));

      return count > 0 ? id : null;
    }),
  );

  return claimed.filter((id) => id !== null);
}

/**
 * Internal workflow bridge, run once a redraw ends however it ended: a claimed screen still without
 * its picture or an option's is marked again, so a run that failed before drawing it, after its
 * steps' retries, leaves it listed for its next try instead of out of the sweep for good.
 */
export async function markUnfinishedRedraws(stepIds: readonly string[]): Promise<number> {
  const steps = await prisma.orm.public.Step.where((row) =>
    and(row.id.in([...stepIds]), row.pictureRemovedAt.isNull(), row.retiredAt.isNull()),
  )
    .select("content", "id", "kind", "mediaAssetId")
    .include("optionPictures", (optionPictures) => optionPictures.select("optionId"))
    .all();

  const unfinished = steps.filter((step) => {
    const drawn = new Set(step.optionPictures.map(({ optionId }) => optionId));

    return (
      (!step.mediaAssetId && getStepImageRequest(step) !== null) ||
      getOptionPictureRequests(step).some(({ optionId }) => !drawn.has(optionId))
    );
  });

  const count = await prisma.orm.public.Step.where((row) =>
    and(row.id.in(unfinished.map(({ id }) => id)), row.pictureRemovedAt.isNull()),
  ).updateAndCount({ pictureRemovedAt: new Date() });

  return count;
}
