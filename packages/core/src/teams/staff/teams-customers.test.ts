import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { handleCompanyEvent } from "../../brands/billing/handle-company-event";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { setMoney, startPaying } from "../_test-utils/paying-team";
import { makeCompany } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { getTeamsCustomer } from "./get-teams-customer";
import { endTeamsPlan, giveTeamsPlan, stopTeamsCard } from "./give-teams-plan";
import { liftAiCeiling } from "./lift-ai-ceiling";
import { countTeamsToDo, listTeamsCustomers } from "./list-teams-customers";
import { openTeamsCompany } from "./open-teams-company";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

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
        .values({ approvedAt: new Date(), name: "Ana", role: "owns", userId })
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

    vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId: STAFF } as Awaited<
      ReturnType<typeof getStaffSessionUser>
    >);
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

    const waiting = foundRow(
      await database
        .insert(tables.teamsPeople)
        .values({ approvedAt: new Date(), name: "Ana" })
        .returning(),
    );

    await expect(database.query.teamsMessages.findMany()).resolves.toMatchObject([
      { kind: "invite" },
    ]);

    await expect(giveTeamsPlan({ organizationId, sent: contract() })).resolves.toMatchObject({
      status: "given",
    });

    await expect(database.query.teamsCompanies.findFirst()).resolves.toMatchObject({
      aiCeilingEndedAt: expect.any(Date),
    });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await expect(
      database.$count(tables.teamsStays, eq(tables.teamsStays.personId, waiting.id)),
    ).resolves.toBe(1);

    await expect(getTeamsCustomer(organizationId)).resolves.toMatchObject({
      contracts: [{ aiInside: true, aiInsideUpTo: 20_000, price: 400, stage: "active" }],
      months: [{ currency: "usd", isRunning: true, personCents: 400 }],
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

  it("goes on after its contract's last day, until our team ends it", async () => {
    const { organizationId } = await makeCompany();
    const given = await giveTeamsPlan({ organizationId, sent: contract() });

    if (given.status !== "given") {
      throw new Error(given.status);
    }

    const over = new Date(`${addIsoDays({ day: today, days: -10 })}T00:00:00Z`);
    const { contractId } = given;

    const { subscriptionId } = foundRow(
      await db
        .update(tables.organizationContracts)
        .set({ endsOn: over })
        .where(eq(tables.organizationContracts.id, contractId))
        .returning(),
    );

    await db
      .update(tables.subscriptions)
      .set({ periodEnd: over })
      .where(eq(tables.subscriptions.id, subscriptionId ?? ""));

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await expect(
      endTeamsPlan({ contractId, lastDay: today, organizationId, why: "They left" }),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    const inTwoDays = new Date(Date.now() + 2 * MS_PER_DAY);

    await expect(hasLivePlan(organizationId, { now: inTwoDays })).resolves.toBe(false);
  });

  it("stops paying by card the day its contract starts, and not before", async () => {
    const company = await makeCompany();
    const { organizationId } = company;
    const customer = `cus_${organizationId}`;

    await db
      .update(tables.organizations)
      .set({ stripeCustomerId: customer })
      .where(eq(tables.organizations.id, organizationId));

    const { id } = fake.addSubscription({ customer, organizationId, startsAt: new Date() });

    fake.set("subscriptions", id, {
      currency: "usd",
      metadata: { kind: "company", organizationId, personCents: "500" },
    });

    await handleCompanyEvent(companyEvent("subscription", id));
    const startsOn = addIsoDays({ day: today, days: 20 });

    await expect(
      giveTeamsPlan({ organizationId, sent: contract({ startsOn }) }),
    ).resolves.toMatchObject({ status: "paidByCard" });

    await expect(stopTeamsCard({ organizationId, startsOn })).resolves.toStrictEqual({
      status: "done",
    });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await expect(
      giveTeamsPlan({ organizationId, sent: contract({ startsOn }) }),
    ).resolves.toMatchObject({ status: "given" });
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
});
