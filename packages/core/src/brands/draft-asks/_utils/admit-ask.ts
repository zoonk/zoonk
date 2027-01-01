import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { type DraftAskKind } from "@zoonk/db/enums";
import { countOnceToday } from "../../_utils/daily-count";
import { NEW_LESSON_MICROS } from "../../billing/_utils/bill-amounts";
import { placeHolds } from "../../billing/holds";
import { hasDraftRoom } from "../../lesson-drafts/_utils/draft-room";
import { findBrandSubscription } from "../../sites/subscription";
import { ASK_COST_MICROS, toAskWork } from "./ask-cost";

/** Far past a day's work, so an ask that keeps failing, which nobody pays us for, ends. */
const ASKS_A_DAY = { free: 5, plan: 300 } as const;

export type Admission =
  | { isFree: boolean; status: "admitted" }
  /** `limited`: enough for one day. `limitReached`: the company's own monthly limit has no room. */
  | { status: "limitReached" | "limited" | "subscriptionNeeded" };

/**
 * Whether the company's work can start, under the team's lock: on its bill while it has a plan, or
 * as the one draft it gets without one.
 */
export async function admitAsk(
  tx: TransactionClient,
  {
    askId,
    kind,
    needsPlan,
    organizationId,
  }: {
    askId: string;
    kind: DraftAskKind;
    /** All of a course is, and the one draft without a plan is a lesson. */
    needsPlan: boolean;
    organizationId: string;
  },
): Promise<Admission> {
  const now = new Date();
  const hasPlan = (await findBrandSubscription({ db: tx, now, organizationId })) !== null;

  if (!hasPlan && needsPlan) {
    return { status: "subscriptionNeeded" };
  }

  if (!hasPlan) {
    const used = await tx.$count(
      tables.brandDraftAsks,
      matching.brandDraftAsks({ isFree: true, organizationId, state: { ne: "failed" } }),
    );

    // The lesson it has, in one more language, is no lesson more.
    const adds = kind === "language" ? 0 : 1;

    if (used > 0 || !(await hasDraftRoom({ adds, organizationId }, tx))) {
      return { status: "subscriptionNeeded" };
    }
  }

  const isToday = await countOnceToday(tx, {
    key: `brand-draft-asks:${organizationId}`,
    limit: hasPlan ? ASKS_A_DAY.plan : ASKS_A_DAY.free,
  });

  if (!isToday) {
    return { status: "limited" };
  }

  if (!hasPlan) {
    return { isFree: true, status: "admitted" };
  }

  const placed = await placeHolds(tx, {
    asks: [{ costMicros: ASK_COST_MICROS[kind], id: toAskWork(askId), work: "system" }],
    now,
    organizationId,
    roomMicros: Number(NEW_LESSON_MICROS),
  });

  // A plan minutes old can lack its price or its first bill, and whoever just paid isn't asked to again.
  return placed.status === "full"
    ? { status: "limitReached" }
    : { isFree: false, status: "admitted" };
}
