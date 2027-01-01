import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveSubscriptionQuery } from "../active-subscription";
import { signUp } from "../guests/_test-utils/guest-auth";
import { postStripeWebhook, stripeSubscription } from "./_test-utils/stripe-webhook";
import {
  type SubscriptionChange,
  registerPlusEndSink,
  registerSubscriptionChangeSink,
} from "./subscription-events";
import type Stripe from "stripe";

vi.hoisted(() => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
});

const stripe = vi.hoisted(() => ({ constructEvent: vi.fn(), retrieve: vi.fn() }));

// Stripe is an external service; the learner's subscription rows are real.
vi.mock("./client", () => ({
  stripeClient: {
    subscriptions: { retrieve: stripe.retrieve },
    webhooks: { constructEventAsync: stripe.constructEvent },
  },
}));

const now = Math.floor(Date.now() / 1000);

type State = { cancelAtPeriodEnd?: boolean; status: Stripe.Subscription.Status };

function deliverUpdated(object: ReturnType<typeof stripeSubscription>) {
  stripe.constructEvent.mockResolvedValue({
    created: now,
    data: { object },
    type: "customer.subscription.updated",
  });

  return postStripeWebhook();
}

/** A website subscriber whose row matches what Stripe holds now. */
async function subscriber(live: State) {
  const { userId } = await signUp({ email: `stale-${randomUUID()}@example.test` });
  const id = `sub_${randomUUID()}`;

  await subscriptionFixture({
    cancelAtPeriodEnd: live.cancelAtPeriodEnd ?? false,
    provider: "stripe",
    referenceId: userId,
    status: live.status,
    stripeCustomerId: `cus_${id}`,
    stripeSubscriptionId: id,
  });

  stripe.retrieve.mockResolvedValue(stripeSubscription({ id, ...live }));
  return { id, userId };
}

async function hasPlus(userId: string) {
  const plus = await db.query.subscriptions.findFirst(
    getActiveSubscriptionQuery({ now: new Date(), userId }),
  );

  return plus !== undefined;
}

function savedRow(id: string) {
  return db.query.subscriptions.findFirst({ where: { stripeSubscriptionId: id } }).then(foundRow);
}

const reported = vi.fn(async (_change: SubscriptionChange) => {});

describe("a Stripe subscription update delivered after a newer one", () => {
  beforeEach(() => {
    registerSubscriptionChangeSink(reported);
  });

  it("keeps Plus off a renewal Stripe couldn't charge when the older 'active' arrives", async () => {
    const { id, userId } = await subscriber({ status: "past_due" });

    const response = await deliverUpdated(stripeSubscription({ id, status: "active" }));

    expect(response.status).toBe(200);
    await expect(savedRow(id)).resolves.toMatchObject({ status: "past_due" });
    await expect(hasPlus(userId)).resolves.toBe(false);
  });

  it("keeps Plus for a learner who paid after a failed renewal when the older 'past_due' arrives", async () => {
    const { id, userId } = await subscriber({ status: "active" });

    const response = await deliverUpdated(stripeSubscription({ id, status: "past_due" }));

    expect(response.status).toBe(200);
    await expect(savedRow(id)).resolves.toMatchObject({ status: "active" });
    await expect(hasPlus(userId)).resolves.toBe(true);
  });

  it("keeps Plus renewing and counts no cancel when the cancel arrives after the learner kept Plus", async () => {
    const { id } = await subscriber({ status: "active" });

    const response = await deliverUpdated(
      stripeSubscription({ cancelAtPeriodEnd: true, id, status: "active" }),
    );

    expect(response.status).toBe(200);
    await expect(savedRow(id)).resolves.toMatchObject({ cancelAtPeriodEnd: false });
    expect(reported).not.toHaveBeenCalled();
  });

  it("says whose Plus ended, so their page's address can follow", async () => {
    const { id, userId } = await subscriber({ status: "canceled" });
    const ended = vi.fn(async () => {});
    registerPlusEndSink(ended);

    stripe.constructEvent.mockResolvedValue({
      created: now,
      data: { object: stripeSubscription({ id, status: "canceled" }) },
      type: "customer.subscription.deleted",
    });

    const response = await postStripeWebhook();

    expect(response.status).toBe(200);
    expect(ended).toHaveBeenCalledExactlyOnceWith(expect.anything(), userId);
  });

  it("counts a cancel made in Stripe once its update arrives", async () => {
    const { id, userId } = await subscriber({ status: "active" });
    const canceled = stripeSubscription({ cancelAtPeriodEnd: true, id, status: "active" });
    stripe.retrieve.mockResolvedValue(canceled);

    const first = await deliverUpdated(canceled);
    const again = await deliverUpdated(canceled);

    expect([first.status, again.status]).toStrictEqual([200, 200]);
    await expect(savedRow(id)).resolves.toMatchObject({ cancelAtPeriodEnd: true });

    expect(reported).toHaveBeenCalledExactlyOnceWith({
      change: "canceled",
      plan: "plus",
      referenceId: userId,
    });
  });
});
