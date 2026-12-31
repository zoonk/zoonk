import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { addIsoDays, getIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { logAiCall } from "../../ai-calls/ai-call-log";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
} from "../../brands/billing/handle-company-event";
import { placeHolds } from "../../brands/billing/holds";
import { listBilledCompanies } from "../../brands/billing/list-billed-companies";
import { anEmail } from "../_test-utils/an-email";
import { asStaff } from "../_test-utils/as-staff";
import { payByCard } from "../_test-utils/pay-by-card";
import { setMoney, startPaying } from "../_test-utils/paying-team";
import { makePlanWorld } from "../_test-utils/plan-world";
import { makeCompany } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { holdForCompany } from "../money/hold-for-company";
import { findOurCompany } from "../our-company";
import { getTeamsCustomer } from "./get-teams-customer";
import { giveTeamsPlan } from "./give-teams-plan";
import { liftAiCeiling } from "./lift-ai-ceiling";
import { countTeamsToDo, listTeamsCustomers } from "./list-teams-customers";
import { openTeamsCompany } from "./open-teams-company";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready", userId: STAFF })),
}));

const STAFF = "01a2a55d-0000-7000-8000-000000000001";
const today = getIsoDay({ now: new Date(), timeZone: "America/New_York" });

let fake: ReturnType<typeof createFakeStripe>;

function contract({
  ai = { inside: true, upTo: 20_000 },
  currency = "USD",
  startsOn = today,
  stops = [],
}: {
  ai?: { inside: boolean; upTo: number | null } | null;
  currency?: string;
  startsOn?: string;
  stops?: string[];
} = {}) {
  return {
    coveredIds: [],
    facts: {
      contactEmail: null,
      contactName: "Luiza Prado",
      contactPhone: null,
      contactRole: null,
      fileName: null,
      fileUrl: null,
      notes: null,
      orderNumber: null,
    },
    requestId: null,
    stops,
    terms: {
      ai,
      endsOn: addIsoDays({ day: startsOn, days: 364 }),
      people: 40,
      plan: "teams",
      price: {
        amount: 400,
        currency,
        payEveryMonths: 1,
        payHow: "bankTransfer",
        unit: "personMonth",
      },
      startsOn,
    },
  };
}

async function openOpal(userId?: string) {
  const company = await makeCompany({ name: "Opal" });
  const { db: database } = company;
  await startPaying(company);

  if (userId) {
    const { id: personId } = foundRow(
      await database
        .insert(tables.teamsPeople)
        .values({ approvedAt: new Date(), email: anEmail(), name: "Ana", role: "owns", userId })
        .returning(),
    );

    await database
      .insert(tables.teamsHistories)
      .values({ by: "person", personId, what: "openCompany" });
  }
}

async function countStatements() {
  const frame = await countDatabaseStatements(countTeamsToDo);

  const list = await countDatabaseStatements(() =>
    listTeamsCustomers({ limit: 50, offset: 0, search: "opal", view: "all" }),
  );

  return { frame: frame.statements, list: list.statements };
}

const findPaused = () =>
  listTeamsCustomers({ limit: 10, offset: 0, search: "quartz", view: "all" });

describe("a company our team looks after", () => {
  beforeEach(async () => {
    await setMoney();
    fake = createFakeStripe();
    stripe.client = fake.client;

    asStaff(STAFF);
  });

  it("is opened for somebody with no account, given a plan and never asked for a card", async () => {
    const opened = await openTeamsCompany({
      sent: {
        country: "US",
        language: "en",
        name: "Serra Azul",
        ownerEmail: "Luiza@serra.example",
        ownerName: "Luiza Prado",
        requestId: null,
        timeZone: "America/New_York",
      },
    });

    if (opened.status !== "opened") {
      throw new Error(opened.status);
    }

    const { organizationId } = opened;
    const database = systemDb(db, organizationId);

    await expect(database.query.teamsMessages.findMany()).resolves.toMatchObject([
      { kind: "invite" },
    ]);

    // Its owner came, and asked somebody in.
    const { id: userId } = await userFixture();
    await database.update(tables.teamsPeople).set({ userId });

    const waiting = foundRow(
      await database
        .insert(tables.teamsPeople)
        .values({ approvedAt: new Date(), email: anEmail(), name: "Ana" })
        .returning(),
    );

    await expect(giveTeamsPlan({ organizationId, sent: contract() })).resolves.toMatchObject({
      status: "given",
    });

    await expect(database.query.teamsCompanies.findFirst()).resolves.toMatchObject({
      aiCeilingEndedAt: expect.any(Date),
    });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await expect(listBilledCompanies()).resolves.toContain(organizationId);

    await expect(
      database.$count(tables.teamsStays, eq(tables.teamsStays.personId, waiting.id)),
    ).resolves.toBe(1);

    await expect(getTeamsCustomer(organizationId)).resolves.toMatchObject({
      contracts: [{ aiInside: true, aiInsideUpTo: 20_000, price: 400, stage: "active" }],
      months: [{ currency: "usd", isNow: true, personCents: 400 }],
      people: 2,
    });
  });

  it("gets no plan without saying who pays for its AI, or in another country's money", async () => {
    const { organizationId } = await makeCompany();

    await expect(
      giveTeamsPlan({ organizationId, sent: contract({ ai: null }) }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      giveTeamsPlan({ organizationId, sent: contract({ ai: { inside: true, upTo: null } }) }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      giveTeamsPlan({ organizationId, sent: contract({ currency: "BRL" }) }),
    ).resolves.toMatchObject({ message: "This company is billed in USD.", status: "invalid" });
  });

  it("pays for AI what it cost the day its contract was given, whatever Stripe asks later", async () => {
    const { organizationId } = await makeCompany();
    await giveTeamsPlan({ organizationId, sent: contract() });
    fake.prices.sellAiAt("300");

    const placed = await db.transaction((tx) =>
      placeHolds(tx, {
        asks: [{ costMicros: 50_000, id: randomUUID(), work: "outline" }],
        now: new Date(),
        organizationId,
      }),
    );

    expect(placed.status).toBe("held");

    await expect(
      db.query.brandHolds.findMany({ where: { organizationId } }),
    ).resolves.toMatchObject([{ heldMicros: 100_000 }]);
  });

  it("pays by card until its contract starts, agreed in one press, even while Stripe doesn't answer", async () => {
    const company = await makeCompany();
    const { organizationId } = company;
    const id = await payByCard(fake, { organizationId });
    await handleCompanyEvent(companyEvent("subscription", id));
    const startsOn = addIsoDays({ day: today, days: 20 });

    // Our team hears that a card stops before anything does.
    const unsaid = await giveTeamsPlan({ organizationId, sent: contract({ startsOn }) });

    expect(unsaid).toMatchObject({ plans: [{ isCard: true }], status: "hasPlan" });

    const stops = "plans" in unsaid ? unsaid.plans.map((plan) => plan.id) : [];

    await expect(
      giveTeamsPlan({ organizationId, sent: contract({ startsOn, stops }) }),
    ).resolves.toMatchObject({ status: "given" });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await reconcileCompanyBill(organizationId);

    expect(fake.rows.subscriptions).toMatchObject([{ cancel_at: null, status: "active" }]);

    vi.setSystemTime(
      getStartOfLocalDay({ localDate: new Date(startsOn), timeZone: "America/New_York" }),
    );

    vi.spyOn(fake.client.subscriptions, "cancel").mockRejectedValueOnce(
      new Error("Stripe is down"),
    );

    await expect(reconcileCompanyBill(organizationId)).rejects.toThrow("Stripe is down");
    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await reconcileCompanyBill(organizationId);

    expect(fake.rows.subscriptions).toMatchObject([{ status: "canceled" }]);
  });

  it("starts no contract on a day another plan had", async () => {
    const company = await makeCompany();
    const { organizationId } = company;
    const { id } = await startPaying(company);
    const endedAt = new Date();

    await db
      .update(tables.subscriptions)
      .set({ endedAt, status: "canceled" })
      .where(eq(tables.subscriptions.id, id));

    const startOn = (startsOn: string) =>
      giveTeamsPlan({ organizationId, sent: contract({ startsOn }) });

    await expect(startOn(today)).resolves.toMatchObject({
      message: expect.stringContaining(addIsoDays({ day: today, days: 1 })),
      status: "invalid",
    });

    await expect(startOn(addIsoDays({ day: today, days: 1 }))).resolves.toMatchObject({
      status: "given",
    });
  });

  it("is on our list while its AI is paused at our ceiling, until our team lifts it", async () => {
    const company = await makeCompany({ name: "Quartz Paused" });
    const { db: database, organizationId } = company;
    await startPaying(company);

    await db
      .update(tables.brandPeriods)
      .set({ settledMicros: 50_000_000n })
      .where(eq(tables.brandPeriods.organizationId, organizationId));

    await expect(findPaused()).resolves.toMatchObject({
      customers: [{ id: organizationId, needs: [{ kind: "aiPaused" }] }],
    });

    await expect(liftAiCeiling({ organizationId })).resolves.toStrictEqual({ status: "done" });

    await expect(findPaused()).resolves.toMatchObject({
      customers: [{ id: organizationId, needs: [] }],
    });

    await expect(database.query.teamsHistories.findMany()).resolves.toMatchObject([
      { by: "zoonk", what: "liftAiCeiling" },
    ]);
  });

  it("costs our Admin as many statements for a dozen companies as for two that share a ceiling", async () => {
    const { id: userId } = await userFixture();
    await Promise.all([openOpal(userId), openOpal(userId)]);
    const two = await countStatements();

    await Promise.all([
      ...Array.from({ length: 8 }, () => openOpal()),
      openOpal(userId),
      openOpal(userId),
    ]);

    await expect(countStatements()).resolves.toStrictEqual(two);
  });

  it("comes first on our list when it made a course and is still alone", async () => {
    const alone = await makeCompany({ name: "Olive Table" });
    await alone.db.insert(tables.teamsTrainings).values({ title: "Allergens" });
    const paying = await makeCompany({ name: "Olive Paying" });
    await startPaying(paying);

    const list = await listTeamsCustomers({ limit: 10, offset: 0, search: "olive", view: "all" });

    expect(list).toMatchObject({
      customers: [
        { id: alone.organizationId, needs: [{ kind: "alone" }], stage: "none" },
        { id: paying.organizationId, needs: [], payHow: "card", stage: "active" },
      ],
      total: 2,
    });
  });

  it("is never our own, which nobody pays for or runs", async () => {
    const ours = await findOurCompany();
    const list = await listTeamsCustomers({ limit: 100, offset: 0, search: "zoonk", view: "all" });

    expect(ours).not.toBeNull();
    expect(JSON.stringify(list)).not.toContain(String(ours));
  });

  it("still asks for what an earlier contract owes, and can take the next one back", async () => {
    const world = await makePlanWorld();
    stripe.client = world.fake.client;
    const { organizationId } = world;

    await world.agree("january", { from: "2027-01-01", to: "2027-01-31" });
    await world.agree("february", { from: "2027-02-01", price: 500, to: "2027-12-31" });

    const read = async () => {
      const customer = await getTeamsCustomer(organizationId);
      const { contracts } = customer.status === "ready" ? customer : { contracts: [] };
      const list = await listTeamsCustomers({ limit: 10_000, offset: 0, view: "all" });

      return {
        contracts: contracts.map(({ stage, startsOn }) => [startsOn && toIsoDay(startsOn), stage]),
        late: "customers" in list && list.customers.find(({ id }) => id === organizationId)?.needs,
        soFar: contracts
          .flatMap(({ soFar }) => soFar.map(({ cents }) => cents))
          .toSorted((a, b) => a - b),
      };
    };

    // A minute after midnight nothing closed January yet, so what it adds is still being counted.
    world.at("2027-02-01", 0.02);
    await world.agree("march", { from: "2027-03-01", price: 600, to: "2027-12-31" });

    const contracts = [
      ["2027-03-01", "upcoming"],
      ["2027-02-01", "active"],
      ["2027-01-01", "ended"],
    ];

    await expect(read()).resolves.toStrictEqual({ contracts, late: [], soFar: [800, 1000] });

    await world.passHour();

    await expect(read()).resolves.toStrictEqual({
      contracts,
      late: [{ days: 1, kind: "late" }],
      soFar: [1000],
    });

    await world.receive("january", "2027-01-31", "2027-02-01");
    await world.endContract("march", "2027-02-01");

    await expect(read()).resolves.toStrictEqual({
      contracts: [
        ["2027-03-01", "takenBack"],
        ["2027-02-01", "active"],
        ["2027-01-01", "ended"],
      ],
      late: [],
      soFar: [1000],
    });
  });

  it("counts what each AI call cost us in one month, when a plan takes another's place", async () => {
    const world = await makePlanWorld();
    stripe.client = world.fake.client;
    const { organizationId } = world;

    async function callAi(costUsd: number) {
      const held = await db.transaction((tx) =>
        holdForCompany(tx, { id: randomUUID(), organizationId, what: "chat" }),
      );

      await logAiCall({
        context: { holdId: held.status === "held" ? held.holdId : "" },
        provenance: {
          costUsd,
          generatedAt: new Date().toISOString(),
          latencyMs: 10,
          model: "openai/gpt-6-sol",
          promptVersion: "1",
          provider: "openai",
          requestedModel: "openai/gpt-6-sol",
          runId: randomUUID(),
          usage: {},
        },
        task: "lesson-content",
      });
    }

    await world.payByCard();
    world.at("2027-01-10");
    await callAi(0.02);
    await world.agree("a", { from: "2027-01-11", to: "2027-12-31" });
    world.at("2027-01-11", 0.02);
    await callAi(0.03);

    const customer = await getTeamsCustomer(organizationId);

    expect(customer).toMatchObject({
      months: [
        { aiCostUsd: 0.03, firstDay: new Date("2027-01-11") },
        { aiCostUsd: 0.02, firstDay: new Date("2027-01-01"), lastDay: new Date("2027-01-10") },
      ],
    });
  });
});
