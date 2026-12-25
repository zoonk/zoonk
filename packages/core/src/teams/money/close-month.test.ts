import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { chargeHold } from "../../brands/billing/charges";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
} from "../../brands/billing/handle-company-event";
import { readMonth, setMoney } from "../_test-utils/paying-team";
import { makeCompany } from "../_test-utils/teams-world";
import { holdForCompany } from "./hold-for-company";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

const PRICE = 1900;
const MONTH_DAYS = 30;

let fake: ReturnType<typeof createFakeStripe>;

const daysAgo = (days: number) => new Date(Date.now() - days * MS_PER_DAY);

type Company = Awaited<ReturnType<typeof makeCompany>>;

async function addPerson(
  { db: database }: Company,
  { from, to, waits = false }: { from: number; to?: number; waits?: boolean },
) {
  const toDay = to === undefined ? null : toUTCMidnight(daysAgo(to));

  const person = foundRow(
    await database
      .insert(tables.teamsPeople)
      .values({ approvedAt: new Date(), leftOn: toDay, name: "Ana" })
      .returning(),
  );

  if (!waits) {
    await database
      .insert(tables.teamsStays)
      .values({ fromDay: toUTCMidnight(daysAgo(from)), personId: person.id, toDay });
  }

  return person;
}

async function useAi(organizationId: string, micros: number) {
  await db.transaction(async (tx) => {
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

async function companyByCard() {
  const company = await makeCompany({ country: "BR", timeZone: "UTC" });
  const { organizationId } = company;
  const customer = `cus_${organizationId}`;

  await db
    .update(tables.organizations)
    .set({ stripeCustomerId: customer })
    .where(eq(tables.organizations.id, organizationId));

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
    const readEnd = () => company.db.query.teamsCompanies.findFirst({ where: { organizationId } });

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
      company.db.$count(
        tables.teamsStays,
        matching.teamsStays({ personId: waiting.id, toDay: { isNull: true } }),
      ),
    ).resolves.toBe(1);

    await expect(company.db.query.teamsCompanies.findFirst()).resolves.toMatchObject({
      currency: "brl",
      organizationId,
    });
  });

  it.each([
    ["with days left", -300],
    ["past its last day, which our team hasn't ended", 1],
  ])(
    "stops a card's plan beside a contract %s, and looks at it again in peace",
    async (_, ends) => {
      const { organizationId, subscriptionId } = await companyByCard();
      const cancel = vi.spyOn(fake.client.subscriptions, "cancel");

      await db
        .insert(tables.subscriptions)
        .values({
          periodEnd: daysAgo(ends),
          periodStart: daysAgo(40),
          plan: "teams",
          provider: "zoonk",
          referenceId: organizationId,
          status: "active",
        });

      await sync(subscriptionId);
      await reconcileCompanyBill(organizationId);

      expect(cancel).toHaveBeenCalledOnce();
      expect(fake.rows.subscriptions).toMatchObject([{ status: "canceled" }]);

      await expect(
        db.$count(
          tables.subscriptions,
          matching.subscriptions({ provider: "stripe", referenceId: organizationId }),
        ),
      ).resolves.toBe(0);
    },
  );
});
