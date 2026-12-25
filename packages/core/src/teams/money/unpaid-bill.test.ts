import { db, foundRow, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownInvoiceEvent } from "../../_test-utils/fake-stripe";
import { STRIPE_DOWN } from "../../_test-utils/fake-stripe-failures";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
} from "../../brands/billing/handle-company-event";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { makePlanWorld } from "../_test-utils/plan-world";
import { listTeamsCustomers } from "../staff/list-teams-customers";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => answerBilling(billingAskSchema.parse(input)),
}));

vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

const STAFF = "01a2a55d-0000-7000-8000-000000000001";
const EVERY_ONE = 10_000;

/** Two people in January, whose card was canceled and is refused on the last bill. */
async function refusedCompany() {
  const world = await makePlanWorld();
  const { fake, organizationId } = world;
  stripe.client = fake.client;
  await world.payByCard();
  await world.cancelCard();

  for (const day of ["2027-02-01", "2027-02-02"]) {
    world.at(day);
    // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
    await world.passHour();
  }

  const invoiceId = String(fake.rows.items[0]?.invoice);

  const hear = async (state: Record<string, unknown>) => {
    fake.set("invoices", invoiceId, state);
    await handleCompanyEvent(ownInvoiceEvent(invoiceId));
  };

  const read = async () => {
    const [{ bills }, list] = await Promise.all([
      world.readBill(),
      listTeamsCustomers({ limit: EVERY_ONE, offset: 0, view: "all" }),
    ]);

    const listed =
      list.status === "ready" ? list.customers.find(({ id }) => id === organizationId) : null;

    return {
      late: listed?.needs.flatMap((need) => (need.kind === "late" ? [need.days] : [])),
      unpaid: bills.map(({ isUnpaid }) => isUnpaid),
    };
  };

  return { fake, hear, invoiceId, organizationId, read, world };
}

/** What a renewal took before we could add the rest: a dollar of AI on it, and the people on an invoice of their own. */
async function splitCompany() {
  const world = await makePlanWorld();
  const { fake } = world;
  stripe.client = fake.client;
  await world.payByCard();
  await world.spendOnAi(1_000_000);
  world.at("2027-02-01", 11);

  const { create } = fake.client.invoiceItems;

  fake.client.invoiceItems.create = async (input, options) => {
    if ((input.metadata as Record<string, string>).charge !== "ai") {
      throw new Error(STRIPE_DOWN);
    }

    return create(input, options);
  };

  await world.hearNews();
  fake.client.invoiceItems.create = create;
  const sent = Math.floor(Date.now() / 1000);

  fake.set("invoices", String(fake.rows.items[0]?.invoice), {
    attempt_count: 1,
    status: "open",
    status_transitions: { finalized_at: sent },
  });

  world.at("2027-02-02");
  await world.runJob();
  const [ai = "", people = ""] = fake.rows.items.map(({ invoice }) => String(invoice));
  fake.set("invoices", people, { attempt_count: 1, status: "open" });

  /** What the owner's page has for that month. */
  const read = async () => {
    const [{ bills }, pages] = await Promise.all([world.readBill(), world.readPages()]);
    const [month] = bills;

    return {
      isUnpaid: month?.isUnpaid,
      pages: pages.get(month?.id ?? "")?.map(({ amountCents, isDue }) => [amountCents, isDue]),
    };
  };

  return { ids: { ai, people }, read, world };
}

describe("a month that's on two invoices", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    { due: 1000, late: "people", paid: "ai", settled: 100 },
    { due: 100, late: "ai", paid: "people", settled: 1000 },
  ] as const)(
    "opens the $late one to pay when only the $paid one was paid",
    async ({ due, late, paid, settled }) => {
      const { ids, read, world } = await splitCompany();
      world.fake.set("invoices", ids[paid], { status: "paid" });

      const half = {
        isUnpaid: true,
        pages: [
          [due, true],
          [settled, false],
        ],
      };

      for (const id of [ids[late], ids[paid], ids[paid], ids[late]]) {
        // oxlint-disable-next-line no-await-in-loop -- The order of the news is what's checked.
        await handleCompanyEvent(ownInvoiceEvent(id));

        // oxlint-disable-next-line no-await-in-loop -- The same.
        await expect(read()).resolves.toStrictEqual(half);
      }

      for (const _ of [1, 2, 3]) {
        // oxlint-disable-next-line no-await-in-loop -- Each hour finds what the last one did.
        await world.runJob();

        // oxlint-disable-next-line no-await-in-loop -- The same.
        await expect(read()).resolves.toStrictEqual(half);
      }

      world.fake.set("invoices", ids[late], { status: "paid" });
      await world.runJob();

      await expect(read()).resolves.toMatchObject({ isUnpaid: false });
    },
  );

  it("opens the older one first when neither was paid", async () => {
    const { read, world } = await splitCompany();
    await world.runJob();

    await expect(read()).resolves.toStrictEqual({
      isUnpaid: true,
      pages: [
        [100, true],
        [1000, true],
      ],
    });
  });
});

describe("the last bill of a card's plan, when the card is refused", () => {
  beforeEach(() => {
    vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId: STAFF } as Awaited<
      ReturnType<typeof getStaffSessionUser>
    >);
  });

  afterEach(() => vi.useRealTimers());

  it("says so to its owner and to our team from the first time, until it's paid", async () => {
    const { hear, read, world } = await refusedCompany();

    await hear({ attempt_count: 0, status: "open" });

    await expect(read()).resolves.toStrictEqual({ late: [], unpaid: [false] });

    await hear({ attempt_count: 1 });
    world.at("2027-02-12");
    await hear({ attempt_count: 5 });

    await expect(read()).resolves.toStrictEqual({ late: [10], unpaid: [true] });

    await hear({ status: "paid" });

    await expect(read()).resolves.toStrictEqual({ late: [], unpaid: [false] });
  });

  it("is found by our job when nobody ever told us, as late as it is", async () => {
    const { fake, invoiceId, organizationId, read, world } = await refusedCompany();
    fake.set("invoices", invoiceId, { attempt_count: 5 });
    world.at("2027-02-12");
    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toStrictEqual({ late: [10], unpaid: [true] });
  });

  it("is the oldest debt our team sees, though a new card failed since", async () => {
    const { hear, read, world } = await refusedCompany();
    await hear({ attempt_count: 5, status: "open" });
    world.at("2027-02-05");
    await world.payByCard();
    world.at("2027-03-05");
    await world.declineCard();
    await world.passHour();
    world.at("2027-03-08");

    await expect(read()).resolves.toMatchObject({ late: [34], unpaid: [false, true] });
  });

  it("stays on its owner's page to be paid, however many bills came since", async () => {
    const { hear, organizationId, world } = await refusedCompany();
    await hear({ attempt_count: 5, status: "open" });

    const { subscriptionId } = foundRow(
      await db.query.brandPeriods.findFirst({ where: { organizationId } }),
    );

    await db
      .insert(tables.brandPeriods)
      .values(
        Array.from({ length: 30 }, (_, month) => ({
          billedAt: new Date(),
          closedAt: new Date(),
          endsAt: new Date(Date.UTC(2028, month + 1, 1, 12)),
          organizationId,
          personCents: 500,
          startsAt: new Date(Date.UTC(2028, month, 1, 12)),
          subscriptionId,
        })),
      );

    const periods = await db.query.brandPeriods.findMany({
      where: { organizationId, startsAt: { gte: new Date("2028-01-01") } },
    });

    await db
      .insert(tables.brandCharges)
      .values(
        periods.map(({ id }) => ({
          amountMicros: 10_000_000n,
          kind: "people" as const,
          occurredAt: new Date(),
          organizationId,
          periodId: id,
          sourceKey: id,
        })),
      );

    const { bills } = await world.readBill();

    expect(bills.filter(({ isUnpaid }) => isUnpaid)).toMatchObject([{ totalCents: 1000 }]);
  });

  it("is owed when our team wrote it off, whether or not we heard of it before", async () => {
    const { fake, invoiceId, organizationId, read, world } = await refusedCompany();
    fake.set("invoices", invoiceId, { attempt_count: 5, status: "uncollectible" });
    world.at("2027-02-12");
    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toStrictEqual({ late: [10], unpaid: [true] });
  });

  it("stops asking once our team settles it in Stripe and nobody tells us", async () => {
    const { fake, hear, invoiceId, organizationId, read } = await refusedCompany();
    await hear({ attempt_count: 1, status: "open" });
    fake.set("invoices", invoiceId, { status: "void" });
    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toStrictEqual({ late: [], unpaid: [false] });
  });
});
