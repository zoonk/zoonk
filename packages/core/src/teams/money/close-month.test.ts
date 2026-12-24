import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { toCents } from "../../brands/billing/_utils/bill-amounts";
import { closePeriod } from "../../brands/billing/_utils/close-period";
import { chargeHold } from "../../brands/billing/charges";
import {
  handleCompanyEvent,
  listBilledCompanies,
  reconcileCompanyBill,
} from "../../brands/billing/handle-company-event";
import { readMonth, setMoney } from "../_test-utils/paying-team";
import { makeCompany } from "../_test-utils/teams-world";
import { holdForCompany } from "./hold-for-company";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

// Stripe is an external service; the ledger it's checked against is real.
vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

const PRICE = 1900;
const MONTH_DAYS = 30;

let fake: ReturnType<typeof createFakeStripe>;

const daysAgo = (days: number) => new Date(Date.now() - days * MS_PER_DAY);

type Company = Awaited<ReturnType<typeof makeCompany>>;

async function addPerson(
  { db }: Company,
  { from, to, waits = false }: { from: number; to?: number; waits?: boolean },
) {
  const toDay = to === undefined ? null : toUTCMidnight(daysAgo(to));

  const person = await db.teamsPerson.create({
    data: { approvedAt: new Date(), leftOn: toDay, name: "Ana" },
  });

  if (!waits) {
    await db.teamsStay.create({
      data: { fromDay: toUTCMidnight(daysAgo(from)), personId: person.id, toDay },
    });
  }

  return person;
}

async function useAi(organizationId: string, micros: number) {
  await prisma.$transaction(async (tx) => {
    const held = await holdForCompany(tx, { id: randomUUID(), organizationId, what: "chat" });

    if (held.status !== "held") {
      throw new Error(`Refused: ${held.status}`);
    }

    await chargeHold(tx, {
      holdId: held.holdId,
      kind: "ai",
      micros,
      occurredAt: new Date(),
      sourceKey: randomUUID(),
    });
  });
}

/** In Brazil, a day before its month by card ends. */
async function companyByCard() {
  const company = await makeCompany();
  const { db, organizationId } = company;
  const customer = `cus_${organizationId}`;
  await db.teamsCompany.updateMany({ data: { country: "BR" }, where: {} });

  await prisma.organization.update({
    data: { stripeCustomerId: customer },
    where: { id: organizationId },
  });

  const { id } = fake.addSubscription({ customer, organizationId, startsAt: daysAgo(29) });

  fake.set("subscriptions", id, {
    currency: "brl",
    metadata: { kind: "company", organizationId, personCents: String(PRICE) },
  });

  return { company, organizationId, subscriptionId: id };
}

const sync = (id: string) => handleCompanyEvent(companyEvent("subscription", id));

const lines = () =>
  new Map(
    fake.rows.items.map(({ amount, currency, metadata }) => [
      metadata.charge,
      `${String(amount)} ${String(currency)}`,
    ]),
  );

async function companyByContract(terms: {
  aiInside: boolean;
  aiInsideUpTo?: bigint;
  price: bigint;
  unit: "everyone" | "personMonth";
}) {
  const company = await makeCompany();
  const { db, organizationId } = company;
  await db.teamsCompany.updateMany({ data: { country: "BR" }, where: {} });

  // Its first month is over, and its last day too: nothing closes by itself.
  const plan = await prisma.subscription.create({
    data: {
      periodEnd: daysAgo(1),
      periodStart: daysAgo(40),
      plan: "teams",
      provider: "zoonk",
      referenceId: organizationId,
      status: "active",
    },
  });

  const contract = await prisma.organizationContract.create({
    data: {
      aiInside: terms.aiInside,
      aiInsideUpTo: terms.aiInsideUpTo,
      currency: "BRL",
      organizationId,
      price: terms.price,
      priceUnit: terms.unit,
      product: "teams",
      state: "agreed",
      subscriptionId: plan.id,
    },
  });

  return { company, contractId: contract.id, organizationId, planId: plan.id };
}

function openContractMonth({
  organizationId,
  personCents,
  planId,
}: {
  organizationId: string;
  personCents: number | null;
  planId: string;
}) {
  return prisma.brandPeriod.create({
    data: {
      currency: "brl",
      endsAt: daysAgo(10),
      organizationId,
      personCents,
      startsAt: daysAgo(40),
      subscriptionId: planId,
      usdRate: 5,
    },
  });
}

describe("closing a company's month", () => {
  beforeEach(async () => {
    await setMoney();
    fake = createFakeStripe();
    stripe.client = fake.client;
  });

  it("bills a month in reais: each person's days and the AI, on the renewal, once", async () => {
    const { company, organizationId, subscriptionId } = await companyByCard();

    await Promise.all([
      addPerson(company, { from: 60 }),
      addPerson(company, { from: 60 }),
      addPerson(company, { from: 26, to: 20 }),
    ]);

    await sync(subscriptionId);

    await expect(readMonth(organizationId)).resolves.toMatchObject({ currency: "brl" });

    await useAi(organizationId, 1_234_567);

    const draft = fake.renew(subscriptionId);
    await sync(subscriptionId);
    fake.forgetKeys();
    await reconcileCompanyBill(organizationId);

    const personDays = 2 * MONTH_DAYS + 7;

    expect(lines()).toStrictEqual(
      new Map([
        ["ai", "617 brl"],
        ["people", `${Math.round((personDays * PRICE) / MONTH_DAYS)} brl`],
      ]),
    );

    expect(fake.rows.items).toHaveLength(2);
    expect(fake.rows.items.every(({ invoice }) => invoice === draft.id)).toBe(true);
    // The next month costs what was agreed, and starts from nothing.
    await expect(readMonth(organizationId)).resolves.toMatchObject({
      personCents: PRICE,
      settledMicros: 0n,
    });
  });

  it("ends our ceiling on its AI with the first bill its card paid, and not with one that failed", async () => {
    const { company, organizationId, subscriptionId } = await companyByCard();
    await Promise.all([addPerson(company, { from: 60 }), addPerson(company, { from: 60 })]);
    await sync(subscriptionId);
    // What a checkout leaves: an invoice of zero, paid.
    const [checkout] = fake.rows.invoices;
    fake.set("invoices", checkout?.id ?? "", { amount_paid: 0, status: "paid" });

    const draft = fake.renew(subscriptionId);
    await sync(subscriptionId);
    const readEnd = () => company.db.teamsCompany.findFirst({ where: { organizationId } });

    fake.set("invoices", draft.id, { amount_paid: 0, status: "open" });
    await reconcileCompanyBill(organizationId);

    await expect(readEnd()).resolves.toMatchObject({ aiCeilingEndedAt: null });

    fake.set("invoices", draft.id, { amount_paid: 3800, status: "paid" });
    await sync(subscriptionId);

    await expect(readEnd()).resolves.toMatchObject({ aiCeilingEndedAt: expect.any(Date) });
  });

  it("bills only the AI of somebody left alone", async () => {
    const { company, organizationId, subscriptionId } = await companyByCard();
    await addPerson(company, { from: 60 });
    await sync(subscriptionId);
    await useAi(organizationId, 1_000_000);
    fake.renew(subscriptionId);
    await sync(subscriptionId);

    expect(lines()).toStrictEqual(new Map([["ai", "500 brl"]]));
  });

  it("lets in whoever waited for the plan", async () => {
    const { company, organizationId, subscriptionId } = await companyByCard();
    await addPerson(company, { from: 60 });
    const waiting = await addPerson(company, { from: 0, waits: true });
    await sync(subscriptionId);

    await expect(
      company.db.teamsStay.count({ where: { personId: waiting.id, toDay: null } }),
    ).resolves.toBe(1);

    await expect(company.db.teamsCompany.findFirst()).resolves.toMatchObject({
      currency: "brl",
      organizationId,
    });
  });

  it("adds a contract's month to its next payment once, and goes on past its last day", async () => {
    const { company, contractId, organizationId, planId } = await companyByContract({
      aiInside: false,
      price: BigInt(PRICE),
      unit: "personMonth",
    });

    await Promise.all([addPerson(company, { from: 60 }), addPerson(company, { from: 60 })]);
    const month = await openContractMonth({ organizationId, personCents: PRICE, planId });

    await prisma.contractPayment.createMany({
      data: [
        { contractId, dueOn: toUTCMidnight(daysAgo(11)) },
        { contractId, dueOn: toUTCMidnight(daysAgo(-19)) },
      ],
    });

    await prisma.brandCharge.create({
      data: {
        amountMicros: 1_000_000n,
        kind: "ai",
        occurredAt: daysAgo(20),
        organizationId,
        periodId: month.id,
        sourceKey: randomUUID(),
        work: "chat",
      },
    });

    await expect(listBilledCompanies()).resolves.toContain(organizationId);

    await Promise.all([reconcileCompanyBill(organizationId), reconcileCompanyBill(organizationId)]);

    const payments = await prisma.contractPayment.findMany({
      orderBy: { dueOn: "asc" },
      where: { contractId },
    });

    expect(payments.map(({ amount }) => amount)).toStrictEqual([BigInt(2 * PRICE + 500), null]);

    const running = await readMonth(organizationId);

    expect(running).toMatchObject({ closedAt: null });
    expect(running.id).not.toBe(month.id);
    expect(fake.rows.items).toHaveLength(0);
  });

  it("counts people until the day our team ended the contract", async () => {
    const { company, contractId, organizationId, planId } = await companyByContract({
      aiInside: false,
      price: BigInt(PRICE),
      unit: "personMonth",
    });

    await Promise.all([addPerson(company, { from: 60 }), addPerson(company, { from: 60 })]);
    await openContractMonth({ organizationId, personCents: PRICE, planId });

    // Its last day was the tenth of thirty.
    await prisma.subscription.update({
      data: { canceledAt: daysAgo(31), periodEnd: daysAgo(30) },
      where: { id: planId },
    });

    await reconcileCompanyBill(organizationId);

    await expect(prisma.contractPayment.findMany({ where: { contractId } })).resolves.toMatchObject(
      [{ amount: BigInt(Math.round((2 * 10 * PRICE) / MONTH_DAYS)) }],
    );
  });

  it("leaves the day a contract starts to the contract, for a company that paid by card", async () => {
    const { company, organizationId, subscriptionId } = await companyByCard();
    await Promise.all([addPerson(company, { from: 60 }), addPerson(company, { from: 60 })]);
    await sync(subscriptionId);
    const period = await readMonth(organizationId);
    const switchedAt = new Date();

    await prisma.subscription.updateMany({
      data: { endedAt: switchedAt },
      where: { stripeSubscriptionId: subscriptionId },
    });

    await prisma.subscription.create({
      data: {
        periodStart: switchedAt,
        plan: "teams",
        provider: "zoonk",
        referenceId: organizationId,
        status: "active",
      },
    });

    await prisma.$transaction((tx) => closePeriod(tx, period));

    const { amountMicros } = await prisma.brandCharge.findFirstOrThrow({
      where: { kind: "people", periodId: period.id },
    });

    // Its month began 29 days ago, and today is the contract's.
    expect(toCents(amountMicros)).toBe(Math.round((2 * 29 * PRICE) / MONTH_DAYS));
  });

  it("adds only the AI past what's inside one price for everybody", async () => {
    const { company, contractId, organizationId, planId } = await companyByContract({
      aiInside: true,
      aiInsideUpTo: 300n,
      price: 500_000n,
      unit: "everyone",
    });

    await Promise.all([addPerson(company, { from: 60 }), addPerson(company, { from: 60 })]);
    const month = await openContractMonth({ organizationId, personCents: null, planId });

    await prisma.contractPayment.create({
      data: { amount: 500_000n, contractId, dueOn: toUTCMidnight(daysAgo(-19)) },
    });

    await prisma.brandCharge.create({
      data: {
        amountMicros: 1_000_000n,
        kind: "ai",
        occurredAt: daysAgo(20),
        organizationId,
        periodId: month.id,
        sourceKey: randomUUID(),
        work: "chat",
      },
    });

    await reconcileCompanyBill(organizationId);

    await expect(prisma.contractPayment.findMany({ where: { contractId } })).resolves.toMatchObject(
      [{ amount: 500_200n }],
    );
  });

  it.each([
    ["with days left", -300],
    ["past its last day, which our team hasn't ended", 1],
  ])(
    "stops a card's plan beside a contract %s, and looks at it again in peace",
    async (_, ends) => {
      const { organizationId, subscriptionId } = await companyByCard();
      const cancel = vi.spyOn(fake.client.subscriptions, "cancel");

      await prisma.subscription.create({
        data: {
          periodEnd: daysAgo(ends),
          periodStart: daysAgo(40),
          plan: "teams",
          provider: "zoonk",
          referenceId: organizationId,
          status: "active",
        },
      });

      await sync(subscriptionId);
      await reconcileCompanyBill(organizationId);

      expect(cancel).toHaveBeenCalledOnce();
      expect(fake.rows.subscriptions).toMatchObject([{ status: "canceled" }]);

      await expect(
        prisma.subscription.count({ where: { provider: "stripe", referenceId: organizationId } }),
      ).resolves.toBe(0);
    },
  );
});
