import "server-only";
import { type TransactionClient, type UsageKind } from "@zoonk/db";
import { PERSON_DAY_STARTS } from "../../brands/billing/_utils/bill-amounts";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { type HoldAsk, placeHolds } from "../../brands/billing/holds";
import { type AllowanceLimit } from "../../entitlements/contract";
import { hasLivePlan } from "../has-live-plan";
import { type SwitchedUse, isOn } from "../money/hold-for-company";

/** What each use is to a company that turned off its calls or its help. The rest has no switch. */
const SWITCHES: Partial<Record<UsageKind, SwitchedUse>> = {
  assist: "help",
  conversation: "calls",
  explanation: "help",
  tutorMessage: "help",
};

type OwnLearning = {
  /** Empty when it costs nothing, such as a lesson that's written. */
  asks: readonly HoldAsk[];
  goalId?: string | null;
  kind: UsageKind;
  lessonId?: string | null;
  now: Date;
  organizationId: string;
  /** Part of something already going on, which a full limit doesn't stop. */
  started?: boolean;
  userId: string;
};

/**
 * `notCovered`: the company doesn't pay for this, so it's theirs, on the free plan everybody has. `waits`: it does,
 * and there's no room until the day in `limit`. The free plan is still theirs until then, and nothing past it.
 */
export type OwnLearningHold =
  | { holdId: string | null; status: "held" }
  | { limit: AllowanceLimit; status: "waits" }
  | { status: "notCovered" };

/** When the running month ends, and so does what its limit holds back. */
async function findMonthEnd(
  tx: TransactionClient,
  { now, organizationId }: Pick<OwnLearning, "now" | "organizationId">,
): Promise<Date | null> {
  const period = await tx.brandPeriod.findFirst({
    orderBy: { startsAt: "desc" },
    select: { endsAt: true },
    where: { closedAt: null, endsAt: { gt: now }, organizationId },
  });

  return period?.endsAt ?? null;
}

/**
 * Sets a company's money aside for something one of its people picked alone, in the write that starts it. Whoever it
 * is and what they picked stay on the hold, which no page, file or answer of the company's reads.
 */
export async function holdOwnLearning(
  tx: TransactionClient,
  { asks, goalId, kind, lessonId, now, organizationId, started = false, userId }: OwnLearning,
): Promise<OwnLearningHold> {
  if (asks.length === 0) {
    return { holdId: null, status: "held" };
  }

  await lockBill(tx, organizationId);

  const use = SWITCHES[kind];
  const isAllowed = started || !use || (await isOn(organizationId, use, { db: tx }));

  if (!isAllowed || !(await hasLivePlan(organizationId, { db: tx, now }))) {
    return { status: "notCovered" };
  }

  const placed = await placeHolds(tx, {
    asks,
    goalId,
    lessonId,
    now,
    organizationId,
    started,
    userId,
  });

  if (placed.status === "held") {
    return { holdId: placed.ids[0] ?? null, status: "held" };
  }

  if (placed.status === "unpaid") {
    return { status: "notCovered" };
  }

  const tier = "plus";

  return placed.status === "personFull"
    ? {
        limit: {
          limit: kind === "goal" ? PERSON_DAY_STARTS.goal : PERSON_DAY_STARTS.lesson,
          period: "day",
          resource: kind,
          tier,
        },
        status: "waits",
      }
    : {
        limit: {
          availableAt: await findMonthEnd(tx, { now, organizationId }),
          // How much the company allows is the company's to know.
          limit: 0,
          period: "rolling30Days",
          resource: "aiSpend",
          tier,
        },
        status: "waits",
      };
}
