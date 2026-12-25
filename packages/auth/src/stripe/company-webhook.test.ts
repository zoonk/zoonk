import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { guestAuth, signUp } from "../guests/_test-utils/guest-auth";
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

const DAY = 86_400;

function plusSubscription({ customer, kind }: { customer: string; kind?: string }) {
  const now = Math.floor(Date.now() / 1000);

  return {
    cancel_at: null,
    cancel_at_period_end: false,
    canceled_at: null,
    customer,
    ended_at: null,
    id: `sub_${randomUUID()}`,
    items: {
      data: [
        {
          current_period_end: now + DAY,
          current_period_start: now,
          id: "si_1",
          price: { id: "price_plus", lookup_key: "plus_monthly", recurring: { interval: "month" } },
        },
      ],
    },
    metadata: kind ? { kind } : {},
    object: "subscription",
    status: "active",
  };
}

function deliver(type: Stripe.Event["type"], object: unknown) {
  stripe.constructEvent.mockResolvedValue({ created: 1, data: { object }, type });

  return guestAuth.handler(
    new Request("http://localhost:3000/api/auth/stripe/webhook", {
      body: "{}",
      headers: { "stripe-signature": "signed" },
      method: "POST",
    }),
  );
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

  it("never reaches Plus: a company's subscription isn't saved as a learner's", async () => {
    const { organizationId, stripeCustomerId } = await companyCustomer();
    const handled = vi.fn(async () => {});
    registerCompanyEventHandler(handled);
    const subscription = plusSubscription({ customer: stripeCustomerId, kind: "company" });

    const responses = await Promise.all([
      deliver("customer.subscription.created", subscription),
      deliver("customer.subscription.created", subscription),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([200, 200]);
    expect(handled).toHaveBeenCalledTimes(2);

    await expect(
      db.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, organizationId)),
    ).resolves.toBe(0);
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
    const subscription = plusSubscription({ customer: `cus_${userId}` });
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
