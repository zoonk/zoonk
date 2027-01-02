import "server-only";
import { type TransactionClient, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type Contract } from "../../contracts/contract";
import { lockPlanDays } from "../../contracts/held-plans";
import { readContracts } from "../../contracts/read-contracts";
import { readFirstTrial, writeTrial } from "../../contracts/trials";
import { claimPlanDays, readPlans } from "../plans/find-plans";
import { findSigner } from "../staff/give-school-plan";
import { PAYS_BY_CARD } from "./save-card-plan";

/** The day it starts is the first. */
const TRIAL_DAYS = 30;

/** Who opened it or came in first, from their session: they hear when it's about to end. */
type Person = { email: string; id: string; name: string };

type Days = { endsOn: Date; startsOn: Date };

/** The last day whoever started it may try. */
function getLastDay({ endedWhy, endsOn, startsOn, stopsOn }: Contract): Date | null {
  // A card takes the days over, and whoever added it was promised all of them.
  if (endedWhy === PAYS_BY_CARD) {
    return endsOn;
  }

  return stopsOn ?? (startsOn && addDays(startsOn, -1));
}

type Asked = { now: Date; person: Person; schoolId: string; tx: TransactionClient };

/**
 * The first trial this person started. Whatever they open next has what's left of its days and spends its amount, so
 * opening many schools gives one trial and not many. Our team gives another to whoever really has two.
 */
async function findFirstTrial({
  now,
  person,
  schoolId,
  tx,
}: Asked): Promise<{ endsOn: Date; id: string } | null> {
  // Two opened at once take turns here, so the second one finds the first. Each wrote their login by now, which
  // holds this row in a way that only this lock goes with.
  await tx.execute(sql`SELECT 1 FROM users WHERE id = ${person.id}::uuid FOR NO KEY UPDATE`);

  const first = await readFirstTrial({
    contactEmail: person.email,
    db: tx,
    now,
    organizationId: schoolId,
    product: "schools",
  });

  const endsOn = first && getLastDay(first);
  return endsOn && first.subscriptionId ? { endsOn, id: first.subscriptionId } : null;
}

/** Whose amount the days after a town spend: the school's own trial, or else the first of whoever is in it. */
async function findTrialToSpend(asked: Asked): Promise<string | undefined> {
  const contracts = await readContracts({
    db: asked.tx,
    now: asked.now,
    organizationIds: [asked.schoolId],
    product: "schools",
  });

  const [own] = contracts
    .filter(({ price, subscriptionId }) => price === null && subscriptionId !== null)
    .toSorted((a, b) => Number(a.createdAt) - Number(b.createdAt));

  return own?.spendsFromId ?? own?.subscriptionId ?? (await findFirstTrial(asked))?.id;
}

/** Whether another one our team confirmed as the same of an official list had a plan: a school tries once. */
async function hadPlanBefore({ now, schoolId, tx }: Omit<Asked, "person">): Promise<boolean> {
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
  return (await readPlans({ db: tx, now, organizationIds })).length > 0;
}

/** One with nothing left to try had its last day yesterday, so it's a school whose trial is over like any other. */
function pickDays({ ownEnd, today }: { ownEnd: Date | null; today: Date }): Days {
  const yesterday = addDays(today, -1);

  if (ownEnd !== null && ownEnd < today) {
    return { endsOn: yesterday, startsOn: yesterday };
  }

  return { endsOn: ownEnd ?? addDays(today, TRIAL_DAYS - 1), startsOn: today };
}

/** False when it has a plan on those days. */
async function giveTrial({
  days: { endsOn, startsOn },
  family,
  now,
  person,
  schoolId,
  spendsFromId,
  tx,
}: Asked & {
  days: Days;
  family: NonNullable<Awaited<ReturnType<typeof findSigner>>>;
  spendsFromId: string | undefined;
}): Promise<boolean> {
  const { timeZone } = family;

  const onThoseDays = await claimPlanDays({
    asked: {
      endsAt: getStartOfLocalDay({ localDate: addDays(endsOn, 1), timeZone }),
      schoolId,
      startsAt: getStartOfLocalDay({ localDate: startsOn, timeZone }),
    },
    family,
    now,
    tx,
  });

  if (onThoseDays.length > 0) {
    return false;
  }

  await writeTrial(tx, {
    contact: person,
    endsOn,
    organizationId: schoolId,
    plan: "schoolAndLessons",
    product: "schools",
    spendsFromId,
    startsOn,
  });

  return true;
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

  const now = new Date();
  const today = getDateInTimeZone({ date: now, timeZone: family.timeZone });
  const asked = { now, person, schoolId, tx };
  const first = await findFirstTrial(asked);

  const ownEnd = (await hadPlanBefore(asked)) ? addDays(today, -1) : (first?.endsOn ?? null);

  // Before it looks at what the school had, so of two at the same moment the second sees the first.
  await lockPlanDays(tx, { headId: family.headId, product: "schools" });

  if ((await readPlans({ db: tx, now, organizationIds: [schoolId] })).length === 0) {
    await giveTrial({
      ...asked,
      days: pickDays({ ownEnd, today }),
      family,
      spendsFromId: first?.id,
    });
  }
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

  const now = new Date();
  const today = getDateInTimeZone({ date: now, timeZone: family.timeZone });
  const asked = { now, person: login.user, schoolId, tx };

  const isGiven = await giveTrial({
    ...asked,
    days: pickDays({ ownEnd: null, today }),
    family,
    spendsFromId: await findTrialToSpend(asked),
  });

  if (isGiven) {
    await tx
      .update(tables.schools)
      .set({ daysAfterTownAt: now })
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
