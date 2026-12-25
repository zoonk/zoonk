import { randomUUID } from "node:crypto";
import { type ContractPayment, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { STRIPE_DOWN } from "../../_test-utils/fake-stripe-failures";
import { chargeHold } from "../../brands/billing/charges";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
  syncCompanySubscription,
} from "../../brands/billing/handle-company-event";
import { recordContractPayment } from "../../contracts/change-contract";
import {
  type ContractFacts,
  type ContractInput,
  type PAY_EVERY_MONTHS,
} from "../../contracts/contract-terms";
import { hasLivePlan } from "../has-live-plan";
import { holdForCompany } from "../money/hold-for-company";
import { cancelTeamsPlan, endTeamsCard, resumeTeamsPlan } from "../money/teams-checkout";
import { endTeamsPlan, giveTeamsPlan } from "../staff/give-teams-plan";
import { setMoney } from "./paying-team";
import { readAsked, readLedger } from "./read-money";
import { makeReads } from "./read-pages";
import { makeCompany } from "./teams-world";

const MORNING = 10;
const NIGHT = 21;
export const CARD_CENTS = 500;
export const CONTRACT_CENTS = 400;

const CURRENCIES: Partial<Record<string, string>> = { BR: "brl", DE: "eur" };

export type PayEvery = (typeof PAY_EVERY_MONTHS)[number] | null;

type Agreed = {
  /** In cents each month, before more is owed. Null when all of it is on their bill. */
  aiInside?: number | null;
  every?: PayEvery;
  from: string;
  price?: number | null;
  to: string;
  unit?: "everyone" | "personMonth";
};

const toDay = (day: string) => new Date(`${day}T00:00:00Z`);

const NO_FACTS: ContractFacts = {
  contactEmail: null,
  contactName: null,
  contactPhone: null,
  contactRole: null,
  fileName: null,
  fileUrl: null,
  notes: null,
  orderNumber: null,
};

function toSent({
  agreed: { aiInside = null, every = 1, from, price = CONTRACT_CENTS, to, unit = "personMonth" },
  currency,
  stops,
}: {
  agreed: Agreed;
  currency: string;
  stops: string[];
}): ContractInput {
  return {
    coveredIds: [],
    facts: NO_FACTS,
    requestId: null,
    stops,
    terms: {
      ai: price === null ? null : { inside: aiInside !== null, upTo: aiInside },
      endsOn: to,
      people: 2,
      plan: "teams",
      price:
        price === null
          ? null
          : {
              amount: price,
              currency: currency.toUpperCase(),
              payEveryMonths: every,
              payHow: "bankTransfer",
              unit,
            },
      startsOn: from,
    },
  };
}

async function chargeAi(organizationId: string, micros: number) {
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

async function leave(
  database: Awaited<ReturnType<typeof makeCompany>>["db"],
  { day, name }: { day: string; name: string },
): Promise<void> {
  await database
    .update(tables.teamsStays)
    .set({ toDay: toDay(day) })
    .where(matching.teamsStays({ person: { name }, toDay: { isNull: true } }));

  await database
    .update(tables.teamsPeople)
    .set({ leftOn: toDay(day) })
    .where(eq(tables.teamsPeople.name, name));
}

async function join(
  database: Awaited<ReturnType<typeof makeCompany>>["db"],
  { day, name, userId }: { day: string; name: string; userId?: string },
): Promise<void> {
  const known = await database.query.teamsPeople.findFirst({ where: { name } });

  const { id: personId } =
    known ??
    foundRow(
      await database
        .insert(tables.teamsPeople)
        .values({ approvedAt: new Date(), name, role: userId ? "owns" : "learns", userId })
        .returning(),
    );

  await database
    .update(tables.teamsPeople)
    .set({ leftOn: null })
    .where(eq(tables.teamsPeople.id, personId));

  await database.insert(tables.teamsStays).values({ fromDay: toDay(day), personId });
}

/** Nothing but Stripe not answering may stop what our events and our job do. */
async function unlessDown<Result>(run: () => Promise<Result>) {
  const answer = await safeAsync(run);

  if (answer.error && answer.error.message !== STRIPE_DOWN) {
    throw answer.error;
  }

  return answer;
}

/** As a card has from before we kept it. */
async function forgetFirstDay(organizationId: string): Promise<void> {
  await db
    .update(tables.subscriptions)
    .set({ startedAt: null })
    .where(eq(tables.subscriptions.referenceId, organizationId));
}

/**
 * One company, its card and its contracts, moved through days that a test names. Everything is ours but Stripe and
 * the staff's passkey, which the test file mocks. Each of its days starts at ten in the morning where it is.
 */
export async function makePlanWorld({
  country = "US",
  people = ["Ada", "Jo"],
  since = "2027-01-01",
  timeZone = "America/New_York",
}: { country?: string; people?: readonly string[]; since?: string; timeZone?: string } = {}) {
  const at = (day: string, hour = MORNING) =>
    vi.setSystemTime(
      getStartOfLocalDay({ localDate: toDay(day), timeZone }).getTime() + hour * MS_PER_HOUR,
    );

  at(since);
  await setMoney();

  const fake = createFakeStripe();
  const { address, db: database, organizationId } = await makeCompany({ country, timeZone });
  const owner = await userFixture();
  const currency = CURRENCIES[country] ?? "usd";
  const customer = `cus_${organizationId}`;
  const given = new Map<string, string>();

  await db
    .update(tables.organizations)
    .set({ stripeCustomerId: customer })
    .where(eq(tables.organizations.id, organizationId));

  for (const [index, name] of people.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- The first is the owner, who has to be the oldest.
    await join(database, { day: since, name, userId: index === 0 ? owner.id : undefined });
  }

  const listCards = () => fake.rows.subscriptions.map(({ id }) => id);
  const listAlive = () => fake.rows.subscriptions.filter((one) => one.ended_at === null);

  const card = { isDeclined: false };
  const getCardId = () => listAlive()[0]?.id ?? "";

  /** The news of the payment that failed comes after it was paid, and twice: what counts is how it is now. */
  async function payFailedCard() {
    const id = getCardId();
    card.isDeclined = false;
    fake.set("subscriptions", id, { status: "active" });
    await handleCompanyEvent(companyEvent("invoice", id));
    await Promise.all([1, 2].map(() => handleCompanyEvent(companyEvent("invoice", id))));
  }

  /** What Stripe does by itself, and its news of it. */
  async function turnClock() {
    for (const id of listCards()) {
      while (fake.turnClock(id)) {
        if (card.isDeclined && !fake.rows.subscriptions.find((one) => one.id === id)?.ended_at) {
          fake.set("subscriptions", id, { status: "past_due" });
        }

        // oxlint-disable-next-line no-await-in-loop -- Each month closes the one before.
        await syncCompanySubscription(id);
      }
    }
  }

  /** Stripe's clock, then what our hourly job does, twice at once as a repeated event would. */
  async function passHour() {
    // Our job reports a company that failed, and asks again the next hour.
    await unlessDown(turnClock);

    await Promise.all([1, 2].map(() => unlessDown(() => reconcileCompanyBill(organizationId))));
  }

  async function agree(name: string, agreed: Agreed) {
    const stops = await db.query.subscriptions.findMany({
      columns: { id: true },
      where: { endedAt: { isNull: true }, referenceId: organizationId },
    });

    const result = await giveTeamsPlan({
      organizationId,
      sent: toSent({ agreed, currency, stops: stops.map(({ id }) => id) }),
    });

    if (result.status === "given") {
      given.set(name, result.contractId);
    }

    return result;
  }

  /** Stripe's side of it, before anybody tells us. */
  function buyCard(startsAt = new Date()): string {
    if (listAlive().length === 0) {
      card.isDeclined = false;
    }

    const { id } = fake.addSubscription({ customer, organizationId, startsAt });

    fake.set("subscriptions", id, {
      created: Math.floor(startsAt.getTime() / MS_PER_SECOND),
      currency,
      metadata: { kind: "company", organizationId, personCents: String(CARD_CENTS) },
    });

    return id;
  }

  return {
    ...makeReads(owner.id, address),
    agree,
    at,
    cancelCard: () => cancelTeamsPlan(organizationId),
    customer,
    db: database,
    declineCard: async () => {
      card.isDeclined = true;
    },
    endCard: () => endTeamsCard(organizationId),
    endContract: (name: string, lastDay: string) =>
      endTeamsPlan({
        contractId: foundRow(given.get(name)) ?? "",
        lastDay,
        organizationId,
        why: "Agreed",
      }),
    failStripe: async (times: number) => {
      fake.fail(customer, times);
    },
    fake,
    forgetFirstDay: () => forgetFirstDay(organizationId),
    /** Every event of its cards comes now, and each of them twice. */
    hearAgain: async () => {
      for (const id of [...listCards(), ...listCards()]) {
        // oxlint-disable-next-line no-await-in-loop -- One after the other is what's checked.
        await handleCompanyEvent(companyEvent("subscription", id));
      }
    },
    hearNews: () => unlessDown(turnClock),
    isOpenOn: async (day: string) => {
      at(day, NIGHT);
      await unlessDown(turnClock);
      return hasLivePlan(organizationId);
    },
    join: (name: string, day: string) => join(database, { day, name }),
    keepCard: () => resumeTeamsPlan(organizationId),
    leave: (name: string, day: string) => leave(database, { day, name }),
    nameOf: (contractId: string) =>
      [...given].find(([, id]) => id === contractId)?.[0] ?? contractId,
    organizationId,
    passHour,
    payByCard: () => syncCompanySubscription(buyCard()),
    payFailedCard,
    /** Its events come in the wrong order, and each of them twice. */
    payTwice: async () => {
      const first = buyCard(new Date(Date.now() - MS_PER_MINUTE));
      const second = buyCard();

      for (const id of [second, first, second, first]) {
        // oxlint-disable-next-line no-await-in-loop -- One after the other is what's checked.
        await handleCompanyEvent(companyEvent("subscription", id));
      }
    },
    readAsked: () => readAsked({ fake, given, organizationId, timeZone }),
    readLedger: () => readLedger(organizationId),
    receive: async (
      name: string,
      dueOn: string,
      paidOn = dueOn,
      kind?: ContractPayment["kind"],
    ) => {
      const { payments } = await readAsked({ fake, given, organizationId, timeZone });

      const payment = payments.find(
        (one) => one.contract === name && one.dueOn === dueOn && (!kind || one.kind === kind),
      );

      return recordContractPayment({ paidOn, paymentId: payment?.id ?? randomUUID() });
    },
    runJob: () => unlessDown(() => reconcileCompanyBill(organizationId)),
    spendOnAi: (micros: number) => chargeAi(organizationId, micros),
    /** It stops trying the card, and ends the plan. */
    stopTrying: async () => {
      const id = getCardId();
      await fake.client.subscriptions.cancel(id);
      await syncCompanySubscription(id);
    },
  };
}

export type PlanWorld = Awaited<ReturnType<typeof makePlanWorld>>;
