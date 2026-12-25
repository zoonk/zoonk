import "server-only";
import { type Goal } from "@zoonk/db";
import { toAllowance } from "../../entitlements/_utils/allowance-view";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { findOpenSponsor } from "../../entitlements/_utils/find-sponsor";
import { loadUsageTotals } from "../../entitlements/_utils/usage-counts";
import { type Allowance, getReachedCap } from "../../entitlements/contract";
import { ownExplanationItems } from "../../lesson-player/_utils/lesson-rows";
import { type HeldStart } from "../../sessions/next-hold-contract";
import { type GoalNext } from "../goal-next-contract";
import { type StopClient } from "./path-facts";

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

async function loadAllowance({
  client,
  goalId,
  now,
  userId,
}: {
  client: StopClient;
  goalId: string;
  now: Date;
  userId: string;
}): Promise<Allowance | null> {
  const viewer = await getEntitlementViewerFor(userId, client, { goalId });

  return (
    viewer &&
    toAllowance({
      now,
      tier: viewer.tier,
      totals: await loadUsageTotals({ client, now, sponsorId: viewer.payerId, userId }),
    })
  );
}

/**
 * The lesson cap that holds each of `lessonIds`, the goal's lessons not yet started in it: set
 * while the learner's lesson starts are used up, for a lesson they haven't started anywhere. A
 * lesson already admitted, from the Library or the goal, stays free to continue, and so does one the
 * goal's company pays for.
 */
export async function loadLessonHolds({
  client,
  goal,
  lessonIds,
  now,
}: {
  client: StopClient;
  goal: Pick<Goal, "id" | "organizationId" | "userId">;
  lessonIds: readonly string[];
  now: Date;
}): Promise<Map<string, HeldStart>> {
  const { userId } = goal;

  const sponsor =
    goal.organizationId && lessonIds.length > 0
      ? await findOpenSponsor({ db: client, now, subject: { goalId: goal.id }, userId })
      : null;

  const paid = sponsor
    ? await client.query.lessons.findMany({
        columns: { id: true },
        where: {
          OR: [{ organizationId: sponsor.organizationId }, { ownerId: userId }],
          id: { in: [...lessonIds] },
        },
      })
    : [];

  const paidIds = new Set(paid.map(({ id }) => id));
  const ownIds = lessonIds.filter((id) => !paidIds.has(id));

  const allowance =
    ownIds.length > 0 ? await loadAllowance({ client, goalId: goal.id, now, userId }) : null;

  const cap = allowance && getReachedCap({ allowance, kind: "lessonStart" });

  if (!allowance || !cap) {
    return new Map();
  }

  const [claimed, explained] = await Promise.all([
    client.query.usageRecords.findMany({
      columns: { targetId: true },
      where: {
        countedAt: { isNotNull: true },
        kind: "lessonStart",
        targetId: { in: [...ownIds] },
        userId,
      },
    }),
    client.query.lessons.findMany({
      columns: { id: true },
      where: { id: { in: [...ownIds] }, planItems: ownExplanationItems(userId).where },
    }),
  ]);

  const admitted = new Set([
    ...claimed.map(({ targetId }) => targetId),
    ...explained.map(({ id }) => id),
  ]);

  const held = toHeldStart({ allowance, cap });

  return new Map(ownIds.flatMap((id) => (admitted.has(id) ? [] : [[id, held]])));
}

/** The lesson cap holding what comes next, for the Up next of a finish. */
export function getNextHold(next: GoalNext): HeldStart | null {
  if (next.status !== "study") {
    return null;
  }

  return next.block.stops.find(({ key }) => key === next.nextKey)?.hold ?? null;
}
