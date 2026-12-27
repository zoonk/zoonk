import "server-only";
import { type TransactionClient, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { claimPlanDays } from "../../contracts/claim-plan-days";
import { readHeldPlans } from "../../contracts/find-plans";
import { toMoments } from "../../contracts/plan-days";
import { findSigner } from "../staff/give-school-plan";
import { PAYS_BY_CARD } from "./save-card-plan";

/** The day it starts is the first. */
const TRIAL_DAYS = 30;

/** Who opened it or came in first, from their session: they hear when it's about to end. */
type Person = { email: string; id: string; name: string };

type Days = { endsOn: string; startsOn: string };

/**
 * The first trial this person started. Whatever they open next has what's left of its days and spends its amount, so
 * opening many schools gives one trial and not many. Our team gives another to whoever really has two.
 */
async function findFirstTrial({
  person,
  schoolId,
  tx,
}: {
  person: Person;
  schoolId: string;
  tx: TransactionClient;
}): Promise<{ endsOn: string; id: string } | null> {
  // Two opened at once take turns here, so the second one finds the first. Each wrote their login by now, which
  // holds this row in a way that only this lock goes with.
  await tx.execute(sql`SELECT 1 FROM users WHERE id = ${person.id}::uuid FOR NO KEY UPDATE`);

  const first = await tx.query.organizationContracts.findFirst({
    columns: { endedWhy: true, endsOn: true, startsOn: true, subscriptionId: true },
    orderBy: { createdAt: "asc" },
    where: {
      contactEmail: person.email,
      givenById: { isNull: true },
      organizationId: { ne: schoolId },
      price: { isNull: true },
      product: "schools",
      spendsFromId: { isNull: true },
      subscriptionId: { isNotNull: true },
    },
  });

  if (!first?.endsOn || !first.startsOn || !first.subscriptionId) {
    return null;
  }

  // A card takes the days over, and whoever added it was promised all of them.
  const endsOn =
    first.endedWhy === PAYS_BY_CARD
      ? addIsoDays({ day: toIsoDay(first.startsOn), days: TRIAL_DAYS - 1 })
      : toIsoDay(first.endsOn);

  return { endsOn, id: first.subscriptionId };
}

/** Whose amount the days after a town spend: the school's own trial, or else the first of whoever is in it. */
async function findTrialToSpend(asked: {
  person: Person;
  schoolId: string;
  tx: TransactionClient;
}): Promise<string | undefined> {
  const own = await asked.tx.query.organizationContracts.findFirst({
    columns: { spendsFromId: true, subscriptionId: true },
    orderBy: { createdAt: "asc" },
    where: {
      organizationId: asked.schoolId,
      price: { isNull: true },
      product: "schools",
      subscriptionId: { isNotNull: true },
    },
  });

  return own?.spendsFromId ?? own?.subscriptionId ?? (await findFirstTrial(asked))?.id;
}

/** Whether another one our team confirmed as the same of an official list had a plan: a school tries once. */
async function hadPlanBefore(tx: TransactionClient, schoolId: string): Promise<boolean> {
  const { officialSchoolId } = foundRow(
    await tx.query.schools.findFirst({
      columns: { officialSchoolId: true },
      where: { id: schoolId },
    }),
  );

  if (!officialSchoolId) {
    return false;
  }

  await tx.execute(
    sql`SELECT 1 FROM official_schools WHERE id = ${officialSchoolId}::uuid FOR UPDATE`,
  );

  // One nobody confirmed may be someone else using the school's name, and takes nothing from it.
  const same = await tx.query.schools.findMany({
    columns: { id: true },
    where: { confirmedAt: { isNotNull: true }, id: { ne: schoolId }, officialSchoolId },
  });

  const organizationIds = same.map(({ id }) => id);
  return (await readHeldPlans({ db: tx, organizationIds, product: "schools" })).length > 0;
}

/** One with nothing left to try had its last day yesterday, so it's a school whose trial is over like any other. */
function pickDays({ ownEnd, today }: { ownEnd: string | null; today: string }): Days {
  const yesterday = addIsoDays({ day: today, days: -1 });

  if (ownEnd !== null && ownEnd < today) {
    return { endsOn: yesterday, startsOn: yesterday };
  }

  return { endsOn: ownEnd ?? addIsoDays({ day: today, days: TRIAL_DAYS - 1 }), startsOn: today };
}

/**
 * Thirty days with everything, from the day a school or a teacher alone opens. Nobody asks for it or gives a card.
 * It's a contract with no price, as one our team gives, so the same page shows it and our team sees it end. Nothing
 * for a school that has a plan or had one, or for a town, whose schools try for themselves.
 */
export async function beginTrial(
  tx: TransactionClient,
  { person, schoolId }: { person: Person; schoolId: string },
): Promise<void> {
  const family = await findSigner(schoolId, tx);

  if (!family || family.kind === "network") {
    return;
  }

  const { timeZone } = family;
  const today = getIsoDay({ now: new Date(), timeZone });

  const first = await findFirstTrial({ person, schoolId, tx });

  const ownEnd = (await hadPlanBefore(tx, schoolId))
    ? addIsoDays({ day: today, days: -1 })
    : (first?.endsOn ?? null);

  const { endsOn, startsOn } = pickDays({ ownEnd, today });
  const { endsAt, startsAt } = toMoments({ endsOn, startsOn, timeZone });

  const onThoseDays = await claimPlanDays({
    asked: { coveredIds: [], endsAt, referenceId: schoolId, startsAt },
    family,
    product: "schools",
    tx,
  });

  const before = await readHeldPlans({ db: tx, organizationIds: [schoolId], product: "schools" });

  if (onThoseDays.length + before.length > 0) {
    return;
  }

  await writeTrial(tx, {
    endsAt,
    endsOn,
    person,
    schoolId,
    spendsFromId: first?.id,
    startsAt,
    startsOn,
  });
}

type Trial = Days & {
  endsAt: Date;
  person: Person;
  schoolId: string;
  spendsFromId: string | undefined;
  startsAt: Date;
};

async function writeTrial(
  tx: TransactionClient,
  { endsAt, endsOn, person, schoolId, spendsFromId, startsAt, startsOn }: Trial,
): Promise<void> {
  const { id: subscriptionId } = foundRow(
    await tx
      .insert(tables.subscriptions)
      .values({
        periodEnd: endsAt,
        periodStart: startsAt,
        plan: "schoolAndLessons",
        provider: "zoonk",
        referenceId: schoolId,
        status: "trialing",
      })
      .returning({ id: tables.subscriptions.id }),
  );

  await tx
    .insert(tables.organizationContracts)
    .values({
      contactEmail: person.email,
      contactName: person.name || person.email,
      endsOn: parseIsoDay(endsOn),
      givenAt: new Date(),
      organizationId: schoolId,
      product: "schools",
      spendsFromId,
      startsOn: parseIsoDay(startsOn),
      state: "agreed",
      subscriptionId,
    });
}

/**
 * A school that just left a town whose plan it had. Its classes go on for thirty days, while it picks a plan of its
 * own, also when it tried once before it was the town's: what it had ends without its principal choosing the day. It
 * gets them once, and they add nothing to what its trial may cost.
 */
export async function giveDaysAfterTown(tx: TransactionClient, schoolId: string): Promise<void> {
  const family = foundRow(await findSigner(schoolId, tx));

  const login = await tx.query.schoolLogins.findFirst({
    columns: {},
    orderBy: { createdAt: "asc" },
    where: { schoolId },
    with: { user: { columns: { email: true, id: true, name: true } } },
  });

  if (!login) {
    return;
  }

  const { timeZone } = family;
  const today = getIsoDay({ now: new Date(), timeZone });
  const days = pickDays({ ownEnd: null, today });
  const { endsAt, startsAt } = toMoments({ ...days, timeZone });
  const spendsFromId = await findTrialToSpend({ person: login.user, schoolId, tx });

  const onThoseDays = await claimPlanDays({
    asked: { coveredIds: [], endsAt, referenceId: schoolId, startsAt },
    family,
    product: "schools",
    tx,
  });

  if (onThoseDays.length === 0) {
    await writeTrial(tx, { ...days, endsAt, person: login.user, schoolId, spendsFromId, startsAt });

    await tx
      .update(tables.schools)
      .set({ daysAfterTownAt: new Date() })
      .where(eq(tables.schools.id, schoolId));
  }
}

/** The first of its people comes in to a school our team opened and gave no plan: its days start with them. */
export async function beginTrialOnEntry({
  schoolId,
  userId,
}: {
  schoolId: string;
  userId: string;
}): Promise<void> {
  const where = matching.subscriptions({ referenceId: schoolId });

  if ((await db.$count(tables.subscriptions, where)) > 0) {
    return;
  }

  await db.transaction(async (tx) => {
    const person = foundRow(await tx.query.users.findFirst({ where: { id: userId } }));
    await beginTrial(tx, { person, schoolId });
  });
}
