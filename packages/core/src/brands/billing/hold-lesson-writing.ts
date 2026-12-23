import "server-only";
import { prisma } from "@zoonk/db";
import { findLessonSponsor } from "../../entitlements/_utils/find-sponsor";
import { LESSON_HOLD_MICROS } from "./_utils/bill-amounts";
import { findHold, placeHolds } from "./holds";

/**
 * For the one run that claimed a lesson's writing: the hold its calls carry. A learner's request may
 * have placed it already; a lesson prepared ahead asks here, for the goal it's prepared for. Null
 * when no company pays. Ids must come from the run's own admission.
 */
export async function holdLessonWriting({
  goalId,
  lessonId,
  userId,
}: {
  goalId?: string;
  lessonId: string;
  userId?: string;
}): Promise<string | null> {
  const placed = await findHold({ id: lessonId, work: "lesson" });

  // A rewrite nobody asked for is upkeep, so an earlier learner's hold never pays for it.
  if (placed) {
    return userId || !placed.settledAt ? placed.id : null;
  }

  if (!userId || !goalId) {
    return null;
  }

  const now = new Date();

  const user = await prisma.user.findUnique({
    select: { isAnonymous: true },
    where: { id: userId },
  });

  const sponsor =
    user && !user.isAnonymous
      ? await findLessonSponsor({ now, subject: { goalId, lessonId }, userId })
      : null;

  if (!sponsor) {
    return null;
  }

  const held = await prisma.$transaction((tx) =>
    placeHolds(tx, {
      asks: [{ id: lessonId, micros: LESSON_HOLD_MICROS, work: "lesson" }],
      goalId,
      lessonId,
      now,
      organizationId: sponsor.organizationId,
      userId,
    }),
  );

  return held?.status === "held" ? (held.ids[0] ?? null) : null;
}
