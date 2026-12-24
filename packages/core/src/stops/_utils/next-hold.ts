import "server-only";
import { type Goal, and, or } from "@zoonk/db";
import { toAllowance } from "../../entitlements/_utils/allowance-view";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { findOpenSponsor } from "../../entitlements/_utils/find-sponsor";
import { loadUsageTotals } from "../../entitlements/_utils/usage-counts";
import { type Allowance, getReachedCap } from "../../entitlements/contract";
import { isOwnExplanationItem } from "../../lesson-player/_utils/lesson-rows";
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
  now,
  userId,
}: {
  client: StopClient;
  now: Date;
  userId: string;
}): Promise<Allowance | null> {
  const [viewer, totals] = await Promise.all([
    getEntitlementViewerFor(userId, client),
    loadUsageTotals({ client, now, userId }),
  ]);

  return viewer && toAllowance({ now, tier: viewer.tier, totals });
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
    ? await client.orm.public.Lesson.where((row) =>
        and(
          or(row.organizationId.eq(sponsor.organizationId), row.ownerId.eq(userId)),
          row.id.in([...lessonIds]),
        ),
      )
        .select("id")
        .all()
    : [];

  const paidIds = new Set(paid.map(({ id }) => id));
  const ownIds = lessonIds.filter((id) => !paidIds.has(id));
  const allowance = ownIds.length > 0 ? await loadAllowance({ client, now, userId }) : null;
  const cap = allowance && getReachedCap({ allowance, kind: "lessonStart" });

  if (!allowance || !cap) {
    return new Map();
  }

  const [claimed, explained] = await Promise.all([
    client.orm.public.UsageRecord.where((row) =>
      and(
        row.countedAt.isNotNull(),
        row.kind.eq("lessonStart"),
        row.targetId.in(ownIds),
        row.userId.eq(userId),
      ),
    )
      .select("targetId")
      .all(),
    client.orm.public.Lesson.where((lesson, tools) =>
      and(
        lesson.id.in(ownIds),
        lesson.planItems.some((item) => isOwnExplanationItem(userId)(item, tools)),
      ),
    )
      .select("id")
      .all(),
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
