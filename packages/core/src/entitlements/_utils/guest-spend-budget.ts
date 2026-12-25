import { type TransactionClient } from "@zoonk/db";
import { GUEST_DAILY_SPEND_BUDGET_MICROS } from "../limits";
import { type EntitlementViewer } from "./entitlement-viewer";
import { claimSharedDay, readSharedDayLeft, refundSharedDay } from "./shared-guest-day";
import { claimSiteGuestSpend, readSiteGuestLeft, refundSiteGuestSpend } from "./site-guest-spend";

/**
 * Whether a guest's cost fits what all guests have left today: the one rule the claim enforces and
 * the offers read, so a guest is never shown a start the claim would refuse.
 */
export function fitsGuestSpend({
  costMicros,
  spentMicros,
}: {
  costMicros: number;
  spentMicros: number;
}): boolean {
  return spentMicros + costMicros <= GUEST_DAILY_SPEND_BUDGET_MICROS;
}

/**
 * GET-only: what all guests spent today, or on a company's site what they spent of its day as a part
 * of zoonk.com's. Takes nothing from it.
 */
export async function readGuestSpentMicros(
  now: Date,
  organizationId?: string | null,
): Promise<number> {
  if (organizationId) {
    const left = await readSiteGuestLeft({ now, organizationId });
    return GUEST_DAILY_SPEND_BUDGET_MICROS - left;
  }

  return GUEST_DAILY_SPEND_BUDGET_MICROS - (await readSharedDayLeft({ now, pool: "zoonk" }));
}

/** On a company's site, guests share that company's day instead of zoonk.com's. */
export async function claimGuestSpend({
  costMicros,
  now,
  organizationId,
  transaction,
}: {
  costMicros: number;
  now: Date;
  organizationId?: string | null;
  transaction: TransactionClient;
}): Promise<boolean> {
  if (organizationId) {
    return claimSiteGuestSpend({ costMicros, now, organizationId, transaction });
  }

  return claimSharedDay({ costMicros, now, pool: "zoonk", transaction });
}

export async function refundGuestSpend({
  costMicros,
  now,
  organizationId,
  transaction,
}: {
  costMicros: number;
  now: Date;
  organizationId?: string | null;
  transaction: TransactionClient;
}): Promise<void> {
  if (organizationId) {
    return refundSiteGuestSpend({ costMicros, now, organizationId, transaction });
  }

  return refundSharedDay({ costMicros, now, pool: "zoonk", transaction });
}

/** A guest has one goal, so where it started is whose guest they are: a company's, or zoonk.com's. */
export async function findGuestHome(
  transaction: TransactionClient,
  userId: string,
): Promise<string | null> {
  const goal = await transaction.query.goals.findFirst({
    columns: { organizationId: true },
    orderBy: { createdAt: "desc" },
    where: { userId },
  });

  return goal?.organizationId ?? null;
}

/** Whose day a guest spends: the company's whose site they're on, or where their goal started. */
export async function findGuestSiteId({
  transaction,
  viewer,
}: {
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<string | null> {
  return viewer.isGuest
    ? (viewer.organizationId ?? findGuestHome(transaction, viewer.userId))
    : null;
}

/**
 * For a call that a feature's own cap admits in the caller's transaction, such as a grade: a
 * guest's also takes from the day all guests share. False means the guest must sign up.
 */
export async function claimGuestShare({
  costMicros,
  transaction,
  userId,
}: {
  costMicros: number;
  transaction: TransactionClient;
  userId: string;
}): Promise<boolean> {
  const user = await transaction.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  if (!user?.isAnonymous) {
    return true;
  }

  return claimGuestSpend({
    costMicros,
    now: new Date(),
    organizationId: await findGuestHome(transaction, userId),
    transaction,
  });
}
