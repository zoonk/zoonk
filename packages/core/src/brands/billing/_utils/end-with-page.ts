import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db, foundRow } from "@zoonk/db";
import { ACTIVE_OWNER, keepOwned } from "../../team/keep-owned";
import { cancelNow } from "./ask-stripe-once";
import type Stripe from "stripe";

const LIVE_STATUSES = new Set<Stripe.Subscription.Status>([
  "active",
  "past_due",
  "trialing",
  "unpaid",
]);

type Page = {
  isOwned: boolean;
  /** When the company lost its page, because it was taken down or went to someone else. */
  lostAt: Date | null;
};

/**
 * An admin owns a page its last owner left. A company of Teams has no page and counts as owned: without an owner it
 * closes, by its own `keepOwned`, and that ends its card.
 */
export async function keepPage(organizationId: string): Promise<Page> {
  const { brandSite, hiddenFrom, kind, members } = foundRow(
    await db.query.organizations.findFirst({
      columns: { kind: true },
      where: { id: organizationId },
      with: {
        brandSite: { columns: { removedAt: true } },
        hiddenFrom: true,
        members: { columns: { id: true }, limit: 1, where: ACTIVE_OWNER },
      },
    }),
  );

  const lostAt = hiddenFrom?.createdAt ?? brandSite?.removedAt ?? null;
  const hasOwner = kind === "teams" || members.length > 0;

  return { isOwned: hasOwner || (lostAt === null && (await keepOwned(organizationId))), lostAt };
}

/** At once without the page, and with the month that's paid without an owner. False when it had ended, or was ending, already. */
export async function endWithPage(
  { cancel_at: cancelAt, cancel_at_period_end: isEnding, id, status }: Stripe.Subscription,
  { isOwned, lostAt }: Page,
): Promise<boolean> {
  if (!LIVE_STATUSES.has(status)) {
    return false;
  }

  if (lostAt) {
    await cancelNow(id);
    return true;
  }

  if (isOwned || isEnding || cancelAt !== null) {
    return false;
  }

  await stripeClient.subscriptions.update(id, { cancel_at_period_end: true });
  return true;
}
