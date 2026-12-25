import "server-only";
import { db, tables } from "@zoonk/db";
import { daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getHourInTimeZone } from "@zoonk/utils/time-zone";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { hasLateLanguage } from "../languages/language-on-its-way";
import { oweMessages } from "../messages/owe-message";
import { IN_NO_MONTH } from "../path/_utils/in-a-month";
import { readToday } from "../people/_utils/read-today";
import { comeBack } from "../people/away";
import { forgetWhoLeft } from "../people/forget-who-left";
import { keepOwned } from "../people/keep-owned";
import { forgetProofs } from "../proof/forget-proofs";
import { notExcusedOn } from "../work/_utils/not-excused";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";

/** Before anybody starts, so what's new is there with their coffee. */
const DAY_STARTS_AT = 4;

const TWO_DAYS = 2;
const REMIND_DAYS: ReadonlySet<number> = new Set([DAYS_PER_WEEK, TWO_DAYS]);

const LOOK_AHEAD_DAYS = 9;
const MONDAY = 1;
const BACK_AT_ONCE = 5;

type OneCompany = { now: Date; organizationId: string };

/**
 * A closed company only has whoever leaves it: last days still end there, and what people did there still
 * goes.
 */
export async function listCompaniesAtDawn(
  now: Date,
): Promise<{ isClosed: boolean; organizationId: string }[]> {
  const companies = await everyCompanyDb(db).query.teamsCompanies.findMany({
    columns: { closedAt: true, organizationId: true, timeZone: true },
    orderBy: { organizationId: "asc" },
  });

  return companies
    .filter(({ timeZone }) => getHourInTimeZone({ date: now, timeZone }) === DAY_STARTS_AT)
    .map(({ closedAt, organizationId }) => ({ isClosed: closedAt !== null, organizationId }));
}

/**
 * Whoever's last day passed is out, what people did there goes 30 days after they left, and so does each proof no law
 * may still ask for.
 */
export async function closeLastDays(company: OneCompany): Promise<void> {
  await keepOwned(company.organizationId);
  await db.transaction((tx) => forgetWhoLeft(tx, company));
  await db.transaction((tx) => forgetProofs(tx, company));
}

export async function bringBackWhoIsDue({ now, organizationId }: OneCompany): Promise<void> {
  const { today } = await readToday(systemDb(db, organizationId), now);

  const people = await systemDb(db, organizationId).query.teamsPeople.findMany({
    columns: { id: true },
    where: { awayUntil: { lte: today }, leftOn: { isNull: true } },
  });

  // After a week everybody was off, a write for each at once would leave no connection for anything else.
  await chunk(people, BACK_AT_ONCE).reduce<Promise<unknown>>(async (earlier, some) => {
    await earlier;

    return Promise.all(
      some.map(({ id: personId }) =>
        db.transaction((tx) => comeBack(tx, { now, organizationId, personId })),
      ),
    );
  }, Promise.resolve());
}

export async function listRenewalLots({ now, organizationId }: OneCompany): Promise<string[][]> {
  const client = systemDb(db, organizationId);

  const [again, ends, isLate, people] = await Promise.all([
    client.$count(
      tables.teamsAssignments,
      matching.teamsAssignments({ everyMonths: { isNotNull: true }, stoppedAt: { isNull: true } }),
    ),
    client.$count(tables.teamsProofs, matching.teamsProofs({ validUntil: { isNotNull: true } })),
    hasLateLanguage(client, now),
    client.query.teamsPeople.findMany({
      columns: { id: true },
      orderBy: { id: "asc" },
      where: { leftOn: { isNull: true }, stays: { toDay: { isNull: true } } },
    }),
  ]);

  if (again + ends === 0 && !isLate) {
    return [];
  }

  return Array.from({ length: Math.ceil(people.length / GIVE_LOT) }, (_, index) =>
    people.slice(index * GIVE_LOT, (index + 1) * GIVE_LOT).map(({ id }) => id),
  );
}

export async function renew({
  now,
  organizationId,
  personIds,
}: OneCompany & { personIds: string[] }): Promise<void> {
  await db.transaction(async (tx) => {
    const works = await giveMissing(tx, { now, organizationId, personIds });

    await Promise.all(
      [...Map.groupBy(works, ({ assignmentId }) => assignmentId)].map(([about, given]) =>
        oweMessages(tx, {
          about,
          kind: "given",
          notBefore: now,
          personIds: given.map(({ personId }) => personId),
        }),
      ),
    );
  });
}

/** One message for each day somebody has things due, however many. Nothing on the day they were given it. */
export async function oweReminders({ now, organizationId }: OneCompany): Promise<void> {
  const client = systemDb(db, organizationId);
  const { timeZone, today } = await readToday(systemDb(db, organizationId), now);

  const works = await client.query.teamsWorks.findMany({
    columns: { dueOn: true },
    where: {
      AND: [IN_NO_MONTH],
      createdAt: { lt: new Date(now.getTime() - MS_PER_DAY) },
      doneOn: { isNull: true },
      dueOn: { gt: today, lte: new Date(today.getTime() + LOOK_AHEAD_DAYS * MS_PER_DAY) },
      person: { leftOn: { isNull: true } },
      ...notExcusedOn(today),
    },
    with: { person: { columns: { id: true, timeZone: true } } },
  });

  const due = works.flatMap(({ dueOn, person }) => {
    const theirDay = getDateInTimeZone({ date: now, timeZone: person.timeZone ?? timeZone });

    return dueOn && REMIND_DAYS.has(daysBetween(theirDay, dueOn))
      ? [{ about: toIsoDay(dueOn), personId: person.id }]
      : [];
  });

  await db.transaction((tx) =>
    Promise.all(
      [...Map.groupBy(due, ({ about }) => about)].map(([about, them]) =>
        oweMessages(tx, {
          about,
          kind: "dueSoon",
          notBefore: now,
          personIds: [...new Set(them.map(({ personId }) => personId))],
        }),
      ),
    ),
  );
}

export async function askKeepers({ now, organizationId }: OneCompany): Promise<void> {
  const client = systemDb(db, organizationId);
  const { today } = await readToday(client, now);

  const trainings = await client.query.teamsTrainings.findMany({
    columns: { id: true, keeperId: true },
    where: { askKeeperOn: { eq: today }, keeperId: { isNotNull: true }, state: "ready" },
  });

  await db.transaction((tx) =>
    Promise.all(
      trainings.map(({ id: about, keeperId }) =>
        oweMessages(tx, {
          about,
          kind: "stillRight",
          notBefore: now,
          personIds: keeperId ? [keeperId] : [],
        }),
      ),
    ),
  );
}

export async function findMonday(company: OneCompany): Promise<Date | null> {
  const { today } = await readToday(systemDb(db, company.organizationId), company.now);
  return today.getUTCDay() === MONDAY ? today : null;
}

/** Once each, and only when somebody in their team needs them: that's read when it leaves. */
export async function oweLeadNotes({
  monday,
  now,
  organizationId,
}: OneCompany & { monday: Date }): Promise<void> {
  const leads = await systemDb(db, organizationId).$groups(
    tables.teamsGroupPeople,
    { by: ["personId"] },
    matching.teamsGroupPeople({ leads: true, person: { leftOn: { isNull: true } } }),
  );

  await db.transaction((tx) =>
    oweMessages(tx, {
      about: toIsoDay(monday),
      kind: "leadWeek",
      notBefore: now,
      personIds: leads.map(({ personId }) => personId),
    }),
  );
}
