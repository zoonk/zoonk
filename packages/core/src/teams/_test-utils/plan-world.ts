import { randomUUID } from "node:crypto";
import { asc, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { readBillLines } from "../../brands/billing/_utils/bill-lines";
import { chargeHold } from "../../brands/billing/charges";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
  syncCompanySubscription,
} from "../../brands/billing/handle-company-event";
import { countAiOwed } from "../../companies/money/count-ai-owed";
import { recordContractPayment } from "../../contracts/change-contract";
import {
  type ContractFacts,
  type ContractInput,
  type PAY_EVERY_MONTHS,
} from "../../contracts/contract-terms";
import { runTeamsCapability } from "../access/run-teams-capability";
import { hasLivePlan } from "../has-live-plan";
import { holdForCompany } from "../money/hold-for-company";
import { seeBill } from "../money/see-bill";
import { cancelTeamsPlan, endTeamsCard, resumeTeamsPlan } from "../money/teams-checkout";
import { endTeamsPlan, giveTeamsPlan } from "../staff/give-teams-plan";
import { setMoney } from "./paying-team";
import { signedInAs } from "./sign-in";
import { makeCompany } from "./teams-world";

const MORNING = 10;
const NIGHT = 21;
export const CARD_CENTS = 500;
export const CONTRACT_CENTS = 400;

const CURRENCIES: Partial<Record<string, string>> = { BR: "brl", DE: "eur" };

type Agreed = {
  /** In cents each month, before more is owed. Null when all of it is on their bill. */
  aiInside?: number | null;
  every?: (typeof PAY_EVERY_MONTHS)[number] | null;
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

/** What the company was ever asked for: each contract's payments, and every line on an invoice of its card. */
async function readAsked({
  fake,
  given,
  organizationId,
}: {
  fake: ReturnType<typeof createFakeStripe>;
  given: ReadonlyMap<string, string>;
  organizationId: string;
}) {
  const payments = await db.query.contractPayments.findMany({
    orderBy: (row) => [asc(row.dueOn), asc(row.id)],
    where: { contract: { organizationId } },
  });

  const nameOf = new Map([...given].map(([name, id]) => [id, name]));

  return {
    card: fake.rows.items.map(({ amount }) => Number(amount)),
    extra: payments.reduce((sum, { extra }) => sum + Number(extra), 0),
    payments: payments.map(({ amount, contractId, dueOn, id }) => ({
      cents: amount === null ? null : Number(amount),
      contract: nameOf.get(contractId),
      dueOn: toIsoDay(dueOn),
      id,
    })),
  };
}

/** What the ledger says each way of paying owes for its months: people, and AI that isn't inside a price. */
async function readLedger(organizationId: string) {
  const periods = await db.query.brandPeriods.findMany({
    where: { organizationId },
    with: { subscription: { columns: { provider: true }, with: { contract: true } } },
  });

  const owed = await Promise.all(
    periods.map(async (period) => {
      const { contract, provider } = period.subscription;
      const lines = await readBillLines(db, period);
      const ofKind = (kind: string) => lines.find((line) => line.kind === kind)?.cents ?? 0;
      return { cents: ofKind("people") + countAiOwed(ofKind("ai"), contract), provider };
    }),
  );

  const sumOf = (by: string) =>
    owed.filter(({ provider }) => provider === by).reduce((sum, { cents }) => sum + cents, 0);

  return { card: sumOf("stripe"), contracts: sumOf("zoonk") };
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

  async function join(name: string, day: string, userId?: string) {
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

  for (const [index, name] of people.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- The first is the owner, who has to be the oldest.
    await join(name, since, index === 0 ? owner.id : undefined);
  }

  const listCards = () => fake.rows.subscriptions.map(({ id }) => id);

  const card = { isDeclined: false };
  const getCardId = () => listCards().at(-1) ?? "";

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
    await turnClock();
    await Promise.all([reconcileCompanyBill(organizationId), reconcileCompanyBill(organizationId)]);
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

  async function payByCard() {
    card.isDeclined = false;
    const { id } = fake.addSubscription({ customer, organizationId, startsAt: new Date() });

    fake.set("subscriptions", id, {
      currency,
      metadata: { kind: "company", organizationId, personCents: String(CARD_CENTS) },
    });

    await syncCompanySubscription(id);
  }

  const findPayment = (name: string, dueOn: string) =>
    db.query.contractPayments
      .findFirst({ where: { contractId: foundRow(given.get(name)), dueOn: { eq: toDay(dueOn) } } })
      .then(foundRow);

  async function readBill() {
    const answer = await signedInAs(owner.id, () =>
      runTeamsCapability({ capability: seeBill, company: address, sent: {} }),
    );

    return seeBill.output.parse(answer.status === "ready" ? answer.data : null);
  }

  return {
    agree,
    at,
    cancelCard: () => cancelTeamsPlan(organizationId),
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
    fake,
    isOpenOn: async (day: string) => {
      at(day, NIGHT);
      await turnClock();
      return hasLivePlan(organizationId);
    },
    join,
    keepCard: () => resumeTeamsPlan(organizationId),
    leave: (name: string, day: string) => leave(database, { day, name }),
    organizationId,
    passHour,
    payByCard,
    payFailedCard,
    readAsked: () => readAsked({ fake, given, organizationId }),
    readBill,
    readLedger: () => readLedger(organizationId),
    receive: async (name: string, dueOn: string, paidOn = dueOn) => {
      const { id } = await findPayment(name, dueOn);
      return recordContractPayment({ paidOn, paymentId: id });
    },
    spendOnAi: (micros: number) => chargeAi(organizationId, micros),
    /** It stops trying the card, and ends the plan. */
    stopTrying: async () => {
      await fake.client.subscriptions.cancel(getCardId());
      await syncCompanySubscription(getCardId());
    },
  };
}

export type PlanWorld = Awaited<ReturnType<typeof makePlanWorld>>;
