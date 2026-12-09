import "server-only";
import { prisma } from "@zoonk/db";
import { getReachedCap } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { ownExplanationItems } from "../../lesson-player/_utils/lesson-rows";
import { toHeldStart } from "../../sessions/_utils/select-next-study-block";
import { type HeldStart } from "../../sessions/completion-queue-contract";
import { type GoalNext } from "../set-contract";

/**
 * The lesson cap that holds what comes next, for the Up next of a finish: set when the next stop is
 * a lesson the learner hasn't started and their lesson starts are used up. A lesson already
 * admitted, and any stop that isn't a lesson, is held by nothing.
 */
export async function loadNextHold({
  next,
  userId,
}: {
  next: GoalNext;
  userId: string;
}): Promise<HeldStart | null> {
  const stop =
    next.status === "set" ? next.set.stops.find(({ key }) => key === next.nextKey) : undefined;

  if (stop?.kind !== "lesson" || stop.status !== "todo" || !stop.lessonId) {
    return null;
  }

  const allowance = await getAllowance();
  const cap = allowance && getReachedCap({ allowance, kind: "lessonStart" });

  if (!allowance || !cap) {
    return null;
  }

  const { lessonId } = stop;

  const [claimed, explained] = await Promise.all([
    prisma.usageRecord.findFirst({
      select: { id: true },
      where: { countedAt: { not: null }, kind: "lessonStart", targetId: lessonId, userId },
    }),
    prisma.lesson.findFirst({
      select: { id: true },
      where: { id: lessonId, planItems: { some: ownExplanationItems(userId).where } },
    }),
  ]);

  return claimed || explained ? null : toHeldStart({ allowance, cap });
}
