import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signUp } from "../guests/_test-utils/guest-auth";
import { postStripeWebhook, stripeSubscription } from "./_test-utils/stripe-webhook";
import { registerCompanyEventHandler } from "./company-events";
import type Stripe from "stripe";

vi.hoisted(() => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
});

const stripe = vi.hoisted(() => ({ constructEvent: vi.fn(), retrieve: vi.fn() }));

// Stripe is an external service; the subscription rows are real.
vi.mock("./client", () => ({
  stripeClient: {
    subscriptions: { retrieve: stripe.retrieve },
    webhooks: { constructEventAsync: stripe.constructEvent },
  },
}));

function deliver(type: Stripe.Event["type"], object: unknown) {
  stripe.constructEvent.mockResolvedValue({ created: 1, data: { object }, type });

  return postStripeWebhook();
}

async function companyCustomer() {
  const stripeCustomerId = `cus_${randomUUID()}`;
  const slug = `papertrail-${randomUUID()}`;

  const organization = foundRow(
    await db
      .insert(tables.organizations)
      .values({ name: "Papertrail Ledger", slug, stripeCustomerId })
      .returning(),
  );

  return { organizationId: organization.id, stripeCustomerId };
}

describe("company events", () => {
  afterEach(() => {
    globalThis.zoonkCompanyEventHandler = undefined;
  });

  it("never reaches Better Auth, which would write a company's new subscription over its old one", async () => {
    const { organizationId, stripeCustomerId } = await companyCustomer();
    const handled = vi.fn(async () => {});
    registerCompanyEventHandler(handled);

    const subscription = stripeSubscription({
      customer: stripeCustomerId,
      metadata: { kind: "company" },
    });

    await db
      .insert(tables.subscriptions)
      .values({
        plan: "company",
        referenceId: organizationId,
        status: "canceled",
        stripeCustomerId,
        stripeSubscriptionId: `sub_${randomUUID()}`,
      });

    const responses = await Promise.all([
      deliver("customer.subscription.updated", subscription),
      deliver("customer.subscription.updated", subscription),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([200, 200]);
    expect(handled).toHaveBeenCalledTimes(2);

    await expect(
      db.query.subscriptions.findMany({ where: { referenceId: organizationId } }),
    ).resolves.toMatchObject([{ status: "canceled" }]);
  });

  it("fails the webhook when the company's bill does, so Stripe sends the event again", async () => {
    const { stripeCustomerId } = await companyCustomer();

    const invoice = {
      customer: stripeCustomerId,
      metadata: {},
      object: "invoice",
      parent: { subscription_details: { metadata: { kind: "company" }, subscription: "sub_1" } },
    };

    const missing = await deliver("invoice.created", invoice);

    registerCompanyEventHandler(async () => {
      throw new Error("The database is away");
    });

    const failed = await deliver("invoice.created", invoice);

    expect([missing.ok, failed.ok]).toStrictEqual([false, false]);
  });

  it("leaves a learner's own Plus events to Plus", async () => {
    const handled = vi.fn(async () => {});
    registerCompanyEventHandler(handled);
    const { userId } = await signUp({ email: `plus-${randomUUID()}@example.test` });
    const subscription = stripeSubscription({ customer: `cus_${userId}` });
    stripe.retrieve.mockResolvedValue({ ...subscription, status: "past_due" });

    await db
      .insert(tables.subscriptions)
      .values({
        plan: "plus",
        referenceId: userId,
        status: "active",
        stripeSubscriptionId: subscription.id,
      });

    await deliver("customer.subscription.updated", subscription);

    expect(handled).not.toHaveBeenCalled();

    await expect(
      db.query.subscriptions.findFirst({ where: { referenceId: userId } }),
    ).resolves.toMatchObject({ status: "past_due" });
  });
});
