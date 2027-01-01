import { randomUUID } from "node:crypto";
import { type ContractPayment, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
  syncCompanySubscription,
} from "../../brands/billing/handle-company-event";
import { hearPauses } from "../../brands/billing/hear-pauses";
import { recordContractPayment } from "../../contracts/change-contract";
import { hasLivePlan } from "../has-live-plan";
import { cancelTeamsPlan, resumeTeamsPlan } from "../money/teams-checkout";
import { endTeamsPlan, giveTeamsPlan } from "../staff/give-teams-plan";
import { makeOwner } from "./act-as-owner";
import { anEmail } from "./an-email";
import { chargeAi } from "./charge-ai";
import { forgetFirstDay } from "./forget-first-day";
import { CARD_CENTS } from "./model-plans";
import { setMoney } from "./paying-team";
import { readAsked, readLedger } from "./read-money";
import { type Agreed, toSent } from "./sent-contract";
import { provenUser } from "./sign-in";
import { makeStripeClock, neverClear } from "./stripe-clock";
import { makeCompany } from "./teams-world";
import { unlessDown } from "./unless-down";

const MORNING = 10;
const NIGHT = 21;

const CURRENCIES: Partial<Record<string, string>> = { BR: "brl", DE: "eur", GB: "gbp", MX: "mxn" };

const toDay = (day: string) => new Date(`${day}T00:00:00Z`);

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
        .values({
          approvedAt: new Date(),
          email: anEmail(),
          name,
          role: userId ? "owns" : "learns",
          userId,
        })
        .returning(),
    );

  await database
    .update(tables.teamsPeople)
    .set({ leftOn: null })
    .where(eq(tables.teamsPeople.id, personId));

  await database.insert(tables.teamsStays).values({ fromDay: toDay(day), personId });
}

/** What our team does in Stripe's dashboard, or Stripe by itself, and tells us. */
const makeStripeSide = ({
  fake,
  getCardId,
}: {
  fake: ReturnType<typeof createFakeStripe>;
  getCardId: () => string;
}) => ({
  pauseCard: async () => {
    fake.pause(getCardId());
    await syncCompanySubscription(getCardId());
  },
  /** Nothing tells us of either. */
  pauseUnheard: () => fake.pause(getCardId()),
  resumeCard: async (anchor: "now" | "unchanged") => {
    fake.resume(getCardId(), anchor);
    await syncCompanySubscription(getCardId());
  },
  resumeUnheard: (anchor: "now" | "unchanged") => fake.resume(getCardId(), anchor),
  /** It stops trying the card, and ends the plan. */
  stopTrying: async () => {
    const id = getCardId();
    await fake.client.subscriptions.cancel(id);
    await syncCompanySubscription(id);
  },
});

/** What our hourly job does: every company's pauses, and then its bill, whatever came of the first. */
async function runJob(organizationId: string) {
  await unlessDown(() => hearPauses());
  return unlessDown(() => reconcileCompanyBill(organizationId));
}

const runTwice = (organizationId: string) => Promise.all([1, 2].map(() => runJob(organizationId)));

type PlanPlace = {
  country?: string;
  people?: readonly string[];
  /** What its page to pay says for each of them. */
  personCents?: number;
  since?: string;
  timeZone?: string;
};

/**
 * One company, its card and its contracts, moved through days that a test names. Everything is ours but Stripe and
 * the staff's passkey, which the test file mocks. Each of its days starts at ten in the morning where it is.
 */
export async function makePlanWorld({
  country = "US",
  personCents = CARD_CENTS,
  people = ["Ada", "Jo"],
  since = "2027-01-01",
  timeZone = "America/New_York",
}: PlanPlace = {}) {
  const at = (day: string, hour = MORNING) =>
    vi.setSystemTime(
      getStartOfLocalDay({ localDate: toDay(day), timeZone }).getTime() + hour * MS_PER_HOUR,
    );

  at(since);
  await setMoney();

  const fake = createFakeStripe();
  const { address, db: database, organizationId } = await makeCompany({ country, timeZone });
  const owner = await provenUser();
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

  const card: { declined: string | null } = { declined: null };
  const getCardId = () => listAlive()[0]?.id ?? "";
  const { tellNews, turnClock, turnSilently } = makeStripeClock({ card, fake });

  /** The news of the payment that failed comes after it was paid, and twice: what counts is how it is now. */
  async function payFailedCard() {
    const id = getCardId();
    card.declined = null;
    fake.set("subscriptions", id, { status: "active" });
    await handleCompanyEvent(companyEvent("invoice", id));
    await Promise.all([1, 2].map(() => handleCompanyEvent(companyEvent("invoice", id))));
  }

  /** Stripe's clock, then what our hourly job does, twice at once as a repeated event would. */
  async function passHour() {
    // Our job reports a company that failed, and asks again the next hour.
    await unlessDown(turnClock);
    await runTwice(organizationId);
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
  function buyCard({
    openedAt,
    startsAt = new Date(Date.now() + listCards().length * MS_PER_SECOND),
  }: { openedAt?: Date; startsAt?: Date } = {}): string {
    const { id } = fake.addSubscription({ customer, organizationId, startsAt });

    fake.set("subscriptions", id, {
      created: Math.floor(startsAt.getTime() / MS_PER_SECOND),
      currency,
      metadata: { kind: "company", organizationId, personCents: String(personCents) },
    });

    fake.addPaidCheckout({ customer, openedAt, subscription: id });

    return id;
  }

  return {
    address,
    ownerId: owner.id,
    ...makeOwner({ company: address, organizationId, ownerId: owner.id }),
    ...makeStripeSide({ fake, getCardId }),
    agree,
    at,
    cancelCard: () => cancelTeamsPlan(organizationId),
    customer,
    db: database,
    declineCard: async () => {
      card.declined = getCardId();
    },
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
      // The newest first, which is the wrong order.
      for (const id of [...listCards().toReversed(), ...listCards().toReversed()]) {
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
    /** On a page opened now, or left open since then. */
    payByCard: (openedAt?: Date) => syncCompanySubscription(buyCard({ openedAt })),
    payFailedCard,
    /** The bank never confirms the first payment. */
    payInVain: () => neverClear({ fake, id: buyCard() }),
    /** Its events come in the wrong order, and each of them twice. */
    payTwice: async () => {
      const first = buyCard({ startsAt: new Date(Date.now() - MS_PER_MINUTE) });
      const second = buyCard();

      for (const id of [second, first, second, first]) {
        // oxlint-disable-next-line no-await-in-loop -- One after the other is what's checked.
        await handleCompanyEvent(companyEvent("subscription", id));
      }
    },
    /** Nothing tells us, so our job finds it. */
    payUnheard: async () => {
      buyCard();
    },
    readAsked: () => readAsked({ fake, given, organizationId, timeZone }),
    readLedger: () => readLedger(organizationId),
    receive: async (
      name: string,
      dueOn: string,
      paidOn: string | null = dueOn,
      kind?: ContractPayment["kind"],
    ) => {
      const { payments } = await readAsked({ fake, given, organizationId, timeZone });

      const payment = payments.find(
        (one) => one.contract === name && one.dueOn === dueOn && (!kind || one.kind === kind),
      );

      return recordContractPayment({ paidOn, paymentId: payment?.id ?? randomUUID() });
    },
    runJob: () => runJob(organizationId),
    runJobTwice: () => runTwice(organizationId),
    spendOnAi: (micros: number) => chargeAi(organizationId, micros),
    tellNews: (how?: { isCut: boolean }) => unlessDown(() => tellNews(how)),
    turnSilently,
  };
}

export type PlanWorld = Awaited<ReturnType<typeof makePlanWorld>>;
