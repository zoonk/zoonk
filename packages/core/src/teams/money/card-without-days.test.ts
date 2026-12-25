import { db, eq, matching, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { type PlanWorld, makePlanWorld } from "../_test-utils/plan-world";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => answerBilling(billingAskSchema.parse(input)),
}));

vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready", userId: STAFF })),
}));

const STAFF = "01a2a55d-0000-7000-8000-000000000001";
const DAY = "2027-01-10";
const NEXT_DAY = "2027-01-11";

async function makeWorld(): Promise<PlanWorld> {
  const world = await makePlanWorld();
  stripe.client = world.fake.client;
  world.at(DAY);
  return world;
}

/** The bank asks whoever pays to confirm it. */
function buyUnconfirmed({ customer, fake, organizationId }: PlanWorld): string {
  const { id, latest_invoice: invoice } = fake.addSubscription({
    customer,
    organizationId,
    startsAt: new Date(),
  });

  fake.set("subscriptions", id, {
    currency: "usd",
    metadata: { kind: "company", organizationId, personCents: "500" },
    status: "incomplete",
  });

  fake.set("invoices", String(invoice), { status: "open", status_transitions: { paid_at: null } });
  return id;
}

const countMonths = ({ organizationId }: PlanWorld) =>
  db.$count(tables.brandPeriods, matching.brandPeriods({ organizationId }));

const readCard = ({ fake }: PlanWorld) => fake.rows.subscriptions.map(({ status }) => status);

describe("a card that has no day, or not all of them", () => {
  beforeEach(() => {
    vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId: STAFF } as Awaited<
      ReturnType<typeof getStaffSessionUser>
    >);
  });

  afterEach(() => vi.useRealTimers());

  it("opens nothing and asks for nothing when its first payment never went through", async () => {
    const world = await makeWorld();
    const id = buyUnconfirmed(world);
    await syncCompanySubscription(id);

    await expect(world.isOpenOn(DAY)).resolves.toBe(false);

    await world.fake.client.subscriptions.cancel(id);
    await syncCompanySubscription(id);

    await expect(world.isOpenOn(DAY)).resolves.toBe(false);

    world.at(NEXT_DAY);
    await world.passHour();

    await expect(countMonths(world)).resolves.toBe(0);
    await expect(world.canPay()).resolves.toBe(true);
  });

  it("starts the day the bank confirms it, not the day it was bought", async () => {
    const world = await makeWorld();
    const id = buyUnconfirmed(world);
    await syncCompanySubscription(id);
    world.at(NEXT_DAY);
    const { fake } = world;
    const paidAt = Math.floor(Date.now() / 1000);
    const invoice = String(fake.rows.subscriptions[0]?.latest_invoice);
    fake.set("invoices", invoice, { status: "paid", status_transitions: { paid_at: paidAt } });
    fake.set("subscriptions", id, { status: "active" });
    await syncCompanySubscription(id);

    // 30 of the month's 31 days, for two people at $5.
    await expect(world.readBill()).resolves.toMatchObject({ month: { totalCents: 968 } });
    await expect(world.isOpenOn(NEXT_DAY)).resolves.toBe(true);
  });

  it("closes when Stripe pauses it, and opens again with it", async () => {
    const world = await makeWorld();
    await world.payByCard();
    const id = String(world.fake.rows.subscriptions[0]?.id);
    world.fake.set("subscriptions", id, { status: "paused" });
    await syncCompanySubscription(id);

    await expect(world.isOpenOn(DAY)).resolves.toBe(false);

    world.fake.set("subscriptions", id, { status: "active" });
    await syncCompanySubscription(id);

    await expect(world.isOpenOn(DAY)).resolves.toBe(true);
  });

  it("costs its share of a whole month when Stripe cut the month short before anybody told us", async () => {
    const world = await makeWorld();
    const { customer, fake, organizationId } = world;
    const { id } = fake.addSubscription({ customer, organizationId, startsAt: new Date() });

    fake.set("subscriptions", id, {
      currency: "usd",
      metadata: { kind: "company", organizationId, personCents: "500" },
    });

    world.at("2027-01-14");
    fake.pause(id);
    await syncCompanySubscription(id);

    // Four days of the month's 31, for two people at $5.
    await expect(world.readBill()).resolves.toMatchObject({ month: { totalCents: 129 } });
  });

  it("is asked for in the currency of its own page, whatever a contract fixed since", async () => {
    const world = await makeWorld();
    await world.db.update(tables.teamsCompanies).set({ currency: "brl" });
    await world.payByCard();

    await expect(world.readBill()).resolves.toMatchObject({
      month: { currency: "usd", totalCents: 1000 },
    });
  });

  it("is canceled and given back once the company was deleted, and counts nothing", async () => {
    const world = await makeWorld();
    await world.close();

    await db
      .delete(tables.teamsCompanies)
      .where(eq(tables.teamsCompanies.organizationId, world.organizationId));

    await world.payByCard();

    expect(readCard(world)).toStrictEqual(["canceled"]);
    expect(world.fake.rows.refunds).toHaveLength(1);
    await expect(countMonths(world)).resolves.toBe(0);
  });

  it("is canceled and given back when no company of ours has its customer", async () => {
    const world = await makeWorld();
    const { fake, organizationId } = world;

    const { id } = fake.addSubscription({
      customer: "cus_nobody",
      organizationId,
      startsAt: new Date(),
    });

    await syncCompanySubscription(id);

    expect(readCard(world)).toStrictEqual(["canceled"]);
    expect(fake.rows.refunds).toHaveLength(1);
    await expect(countMonths(world)).resolves.toBe(0);
  });

  it("leaves its company in for the day, and free to add another, when its customer is deleted", async () => {
    const world = await makeWorld();
    const { customer, fake, organizationId } = world;
    await world.payByCard();

    // As Stripe's dashboard does.
    fake.rows.customers.push({ deleted: true, id: customer, metadata: {} });
    await fake.client.subscriptions.cancel(String(fake.rows.subscriptions[0]?.id));
    await world.passHour();

    await expect(world.isOpenOn(DAY)).resolves.toBe(true);
    await expect(world.canPay()).resolves.toBe(true);

    world.at(NEXT_DAY);
    await world.passHour();

    await expect(
      db.$count(
        tables.brandUnpaidInvoices,
        matching.brandUnpaidInvoices({ period: { organizationId } }),
      ),
    ).resolves.toBe(1);

    expect(fake.rows.items).toHaveLength(0);
  });

  it("stopped the first time the company closed, though Stripe only hears after the second", async () => {
    const world = await makeWorld();
    await world.payByCard();
    await world.failStripe(Number.POSITIVE_INFINITY);
    await world.close();
    await world.open();

    world.at(NEXT_DAY);
    await world.close();
    await world.failStripe(0);
    await world.passHour();

    // A day of the month's 31, for two people at $5.
    await expect(world.readBill()).resolves.toMatchObject({ bills: [{ totalCents: 32 }] });
  });

  it("doesn't cost the next one its place when it ended in Stripe and nobody told us", async () => {
    const world = await makeWorld();
    const { client, rows } = world.fake;
    await world.payByCard();
    await client.subscriptions.cancel(String(rows.subscriptions[0]?.id));
    world.at(NEXT_DAY);
    await world.payByCard();

    expect(readCard(world)).toStrictEqual(["canceled", "active"]);
    expect(rows.refunds).toHaveLength(0);
    await expect(world.isOpenOn(NEXT_DAY)).resolves.toBe(true);
  });

  it("isn't replaced by a contract while the company is closed", async () => {
    const world = await makeWorld();
    await world.close();
    const terms = { from: NEXT_DAY, to: "2027-12-31" };

    await expect(world.agree("a", terms)).resolves.toMatchObject({ status: "invalid" });

    await world.open();

    await expect(world.agree("a", terms)).resolves.toMatchObject({ status: "given" });
  });

  it("has a page from before the closing expired once Stripe answers, though the company opened again", async () => {
    const world = await makeWorld();
    const { checkouts } = world.fake.rows;
    await world.canPay();
    await world.failStripe(Number.POSITIVE_INFINITY);
    await world.close();
    await world.open();
    await world.failStripe(0);

    // Nobody is sent to it again, before our job ran either.
    await expect(world.canPay()).resolves.toBe(true);

    expect(checkouts).toMatchObject([{ status: "open" }, { status: "open" }]);

    await world.passHour();

    expect(checkouts).toMatchObject([{ status: "expired" }, { status: "open" }]);
  });

  it("has its open page expired when the company closes, so nobody pays for nothing", async () => {
    const world = await makeWorld();

    await expect(world.canPay()).resolves.toBe(true);

    await world.close();

    expect(world.fake.rows.checkouts).toMatchObject([{ status: "expired" }]);
  });
});
