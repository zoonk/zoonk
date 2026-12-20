import "server-only";
import { prisma } from "@zoonk/db";
import { type ImageScope, getImageScope } from "../lessons/image-scope";

/**
 * A picture whose drawings all failed their check is drawn again a day later, from a fresh plan, at
 * most this many times. Most losses are a drawing that came out wrong by chance, which a later try
 * gets right; one that keeps failing isn't paid for again.
 */
const PICTURE_REDRAWS = 2;

const SCREENS_PER_SWEEP = 100;

export type ReopenedLesson = { contentScope: NonNullable<ImageScope>; lessonId: string };

/**
 * Internal bridge for the daily sweep: clears the mark on screens whose picture was taken out and
 * counts the try, so the lesson's picture workflow draws them again. Each screen is claimed in its
 * own write, from the values read, so two sweeps never both redraw it.
 */
export async function reopenRemovedPictures(): Promise<ReopenedLesson[]> {
  const steps = await prisma.step.findMany({
    orderBy: { pictureRemovedAt: "asc" },
    select: {
      id: true,
      lesson: { select: { id: true, owner: { select: { isAnonymous: true } }, ownerId: true } },
      pictureRedraws: true,
      pictureRemovedAt: true,
    },
    take: SCREENS_PER_SWEEP,
    where: {
      pictureRedraws: { lt: PICTURE_REDRAWS },
      pictureRemovedAt: { not: null },
      retiredAt: null,
      staged: false,
    },
  });

  const claimed = await Promise.all(
    steps.map(async ({ id, lesson, pictureRedraws, pictureRemovedAt }) => {
      const contentScope = getImageScope({ owner: lesson.owner, ownerId: lesson.ownerId });

      if (!contentScope) {
        return null;
      }

      const { count } = await prisma.step.updateMany({
        data: { pictureRedraws: pictureRedraws + 1, pictureRemovedAt: null },
        where: { id, pictureRedraws, pictureRemovedAt },
      });

      return count > 0 ? { contentScope, lessonId: lesson.id } : null;
    }),
  );

  return [
    ...new Map(
      claimed.flatMap((lesson) => (lesson ? [[lesson.lessonId, lesson] as const] : [])),
    ).values(),
  ];
}
