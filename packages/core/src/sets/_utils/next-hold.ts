import "server-only";
import { prisma } from "@zoonk/db";
import { type Allowance, getReachedCap } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { ownExplanationItems } from "../../lesson-player/_utils/lesson-rows";
import { type HeldStart } from "../../sessions/next-hold-contract";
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

/** The lesson-start cap a learner has reached, as a screen says it: its size and when it frees. */
function toHeldStart({
  allowance,
  cap,
}: {
  allowance: Allowance;
  cap: NonNullable<ReturnType<typeof getReachedCap>>;
}): HeldStart {
  const item = allowance.items.find(({ kind }) => kind === "lessonStart");

  const limits = {
    day: item?.dailyLimit,
    rolling30Days: item?.rollingLimit,
    total: item?.totalLimit,
  };

  return {
    limit: {
      availableAt:
        (cap.period === "day" ? allowance.resets.day : cap.availableAt)?.toISOString() ?? null,
      limit: limits[cap.period] ?? 0,
      period: cap.period,
      resource: "lessonStart",
      tier: cap.tier,
    },
    status: "limitReached",
  };
}
