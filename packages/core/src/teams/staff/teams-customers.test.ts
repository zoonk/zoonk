import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { closePeriod } from "../../brands/billing/_utils/close-period";
import {
  handleCompanyEvent,
  listBilledCompanies,
  reconcileCompanyBill,
} from "../../brands/billing/handle-company-event";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { setMoney, startPaying } from "../_test-utils/paying-team";
import { makeCompany } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { getTeamsCustomer } from "./get-teams-customer";
import { giveTeamsPlan } from "./give-teams-plan";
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
  const { db } = company;
  await startPaying(company);

  if (userId) {
    const { id: personId } = await db.teamsPerson.create({
      data: { approvedAt: new Date(), name: "Ana", role: "owns", userId },
    });

    await db.teamsHistory.create({ data: { by: "person", personId, what: "openCompany" } });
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
    const db = systemDb(prisma, organizationId);
    const waiting = await db.teamsPerson.create({ data: { approvedAt: new Date(), name: "Ana" } });

    await expect(db.teamsMessage.findMany()).resolves.toMatchObject([{ kind: "invite" }]);

    await expect(giveTeamsPlan({ organizationId, sent: contract() })).resolves.toMatchObject({
      status: "given",
    });

    await expect(db.teamsCompany.findFirst()).resolves.toMatchObject({
      aiCeilingEndedAt: expect.any(Date),
    });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);
    await expect(listBilledCompanies()).resolves.toContain(organizationId);
    await expect(db.teamsStay.count({ where: { personId: waiting.id } })).resolves.toBe(1);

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

  it("pays by card until its contract starts, agreed in one press, even while Stripe doesn't answer", async () => {
    const company = await makeCompany();
    const { organizationId } = company;
    const customer = `cus_${organizationId}`;

    await prisma.organization.update({
      data: { stripeCustomerId: customer },
      where: { id: organizationId },
    });

    const { id } = fake.addSubscription({ customer, organizationId, startsAt: new Date() });

    fake.set("subscriptions", id, {
      currency: "usd",
      metadata: { kind: "company", organizationId, personCents: "500" },
    });

    await handleCompanyEvent(companyEvent("subscription", id));
    const startsOn = addIsoDays({ day: today, days: 20 });

    // Our team hears that a card stops before anything does.
    const unsaid = await giveTeamsPlan({ organizationId, sent: contract({ startsOn }) });

    expect(unsaid).toMatchObject({ plans: [{ provider: "stripe" }], status: "hasPlan" });

    const stops = "plans" in unsaid ? unsaid.plans.map((plan) => plan.id) : [];

    vi.spyOn(fake.client.subscriptions, "update").mockRejectedValueOnce(
      new Error("Stripe is down"),
    );

    await expect(
      giveTeamsPlan({ organizationId, sent: contract({ startsOn, stops }) }),
    ).resolves.toMatchObject({ status: "given" });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);
    expect(fake.rows.subscriptions).toMatchObject([{ cancel_at: null, status: "active" }]);

    await reconcileCompanyBill(organizationId);

    const firstMoment = getStartOfLocalDay({
      localDate: new Date(startsOn),
      timeZone: "America/New_York",
    });

    expect(fake.rows.subscriptions).toMatchObject([{ cancel_at: firstMoment.getTime() / 1000 }]);
  });

  it("starts no contract on a day another plan was already billed for", async () => {
    const company = await makeCompany();
    const { organizationId } = company;
    const { id } = await startPaying(company);
    const endedAt = new Date();

    await prisma.subscription.update({ data: { endedAt, status: "canceled" }, where: { id } });
    const period = await prisma.brandPeriod.findFirstOrThrow({ where: { organizationId } });
    await prisma.$transaction((tx) => closePeriod(tx, period));

    const startOn = (startsOn: string) =>
      giveTeamsPlan({ organizationId, sent: contract({ startsOn }) });

    await expect(startOn(today)).resolves.toMatchObject({
      message: expect.stringContaining(today),
      status: "invalid",
    });

    await expect(startOn(addIsoDays({ day: today, days: 1 }))).resolves.toMatchObject({
      status: "given",
    });
  });

  it("is on our list while its AI is paused at our ceiling, until our team lifts it", async () => {
    const company = await makeCompany({ name: "Quartz Paused" });
    const { db, organizationId } = company;
    await startPaying(company);

    await prisma.brandPeriod.updateMany({
      data: { settledMicros: 50_000_000n },
      where: { organizationId },
    });

    await expect(findPaused()).resolves.toMatchObject({
      customers: [{ id: organizationId, needs: [{ kind: "aiPaused" }] }],
    });

    await expect(liftAiCeiling({ organizationId })).resolves.toStrictEqual({ status: "done" });

    await expect(findPaused()).resolves.toMatchObject({
      customers: [{ id: organizationId, needs: [] }],
    });

    await expect(db.teamsHistory.findMany()).resolves.toMatchObject([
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
    await alone.db.teamsTraining.create({ data: { title: "Allergens" } });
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
