import "server-only";
import { prisma } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getHourInTimeZone } from "@zoonk/utils/time-zone";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { hasLateLanguage } from "../languages/language-on-its-way";
import { oweMessages } from "../messages/owe-message";
import { readToday } from "../people/_utils/read-today";
import { comeBack } from "../people/away";
import { endLastDays } from "../people/end-last-days";
import { forgetWhoLeft } from "../people/forget-who-left";
import { forgetProofs } from "../proof/forget-proofs";
import { daysBetween } from "../work/_utils/days";
import { notExcusedOn } from "../work/_utils/not-excused";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";

/** Before anybody starts, so what's new is there with their coffee. */
const DAY_STARTS_AT = 4;

const WEEK_DAYS = 7;
const TWO_DAYS = 2;
const REMIND_DAYS: ReadonlySet<number> = new Set([WEEK_DAYS, TWO_DAYS]);

const LOOK_AHEAD_DAYS = 9;
const MONDAY = 1;
const BACK_AT_ONCE = 5;

type OneCompany = { now: Date; organizationId: string };

/**
 * Companies where the day is starting now. A closed one only has whoever leaves it: last days still end there,
 * and what people did there still goes.
 */
export async function listCompaniesAtDawn(
  now: Date,
): Promise<{ isClosed: boolean; organizationId: string }[]> {
  const companies = await everyCompanyDb(prisma).teamsCompany.findMany({
    orderBy: { organizationId: "asc" },
    select: { closedAt: true, organizationId: true, timeZone: true },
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
  await endLastDays(company);
  await prisma.$transaction((tx) => forgetWhoLeft(tx, company));
  await prisma.$transaction((tx) => forgetProofs(tx, company));
}

/** Whoever said they'd be back today is. */
export async function bringBackWhoIsDue({ now, organizationId }: OneCompany): Promise<void> {
  const { today } = await readToday(systemDb(prisma, organizationId), now);

  const people = await systemDb(prisma, organizationId).teamsPerson.findMany({
    select: { id: true },
    where: { awayUntil: { lte: today }, leftOn: null },
  });

  // After a week everybody was off, a write for each at once would leave no connection for anything else.
  await chunk(people, BACK_AT_ONCE).reduce<Promise<unknown>>(async (earlier, some) => {
    await earlier;

    return Promise.all(
      some.map(({ id: personId }) =>
        prisma.$transaction((tx) => comeBack(tx, { now, organizationId, personId })),
      ),
    );
  }, Promise.resolve());
}

/**
 * Everybody, in lots, when something here comes around again, or a language they waited for isn't there yet.
 * Nobody when neither does.
 */
export async function listRenewalLots({ now, organizationId }: OneCompany): Promise<string[][]> {
  const db = systemDb(prisma, organizationId);

  const [again, isLate, people] = await Promise.all([
    db.teamsAssignment.count({ where: { everyMonths: { not: null }, stoppedAt: null } }),
    hasLateLanguage(db, now),
    db.teamsPerson.findMany({
      orderBy: { id: "asc" },
      select: { id: true },
      where: { leftOn: null, stays: { some: { toDay: null } } },
    }),
  ]);

  if (again === 0 && !isLate) {
    return [];
  }

  return Array.from({ length: Math.ceil(people.length / GIVE_LOT) }, (_, index) =>
    people.slice(index * GIVE_LOT, (index + 1) * GIVE_LOT).map(({ id }) => id),
  );
}

/** The next round of what comes back every year, a month before its day. */
export async function renew({
  now,
  organizationId,
  personIds,
}: OneCompany & { personIds: string[] }): Promise<void> {
  await prisma.$transaction(async (tx) => {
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
  const db = systemDb(prisma, organizationId);
  const { timeZone, today } = await readToday(systemDb(prisma, organizationId), now);

  const works = await db.teamsWork.findMany({
    select: { dueOn: true, person: { select: { id: true, timeZone: true } } },
    where: {
      assignment: { pathId: null },
      createdAt: { lt: new Date(now.getTime() - MS_PER_DAY) },
      doneOn: null,
      dueOn: { gt: today, lte: new Date(today.getTime() + LOOK_AHEAD_DAYS * MS_PER_DAY) },
      person: { leftOn: null },
      ...notExcusedOn(today),
    },
  });

  const due = works.flatMap(({ dueOn, person }) => {
    const theirDay = getDateInTimeZone({ date: now, timeZone: person.timeZone ?? timeZone });

    return dueOn && REMIND_DAYS.has(daysBetween(theirDay, dueOn))
      ? [{ about: dueOn.toISOString().slice(0, "2026-01-15".length), personId: person.id }]
      : [];
  });

  await prisma.$transaction((tx) =>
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

/** Whoever keeps a course right is asked on the day half a year passed. After that it waits on their Today. */
export async function askKeepers({ now, organizationId }: OneCompany): Promise<void> {
  const db = systemDb(prisma, organizationId);
  const { today } = await readToday(db, now);

  const trainings = await db.teamsTraining.findMany({
    select: { id: true, keeperId: true },
    where: { askKeeperOn: today, keeperId: { not: null }, state: "ready" },
  });

  await prisma.$transaction((tx) =>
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

/** The Monday it is there, or null on any other day. */
export async function findMonday(company: OneCompany): Promise<Date | null> {
  const { today } = await readToday(systemDb(prisma, company.organizationId), company.now);
  return today.getUTCDay() === MONDAY ? today : null;
}

/** Each lead hears once, and only when somebody in their team needs them: that's read when it leaves. */
export async function oweLeadNotes({
  monday,
  now,
  organizationId,
}: OneCompany & { monday: Date }): Promise<void> {
  const leads = await systemDb(prisma, organizationId).teamsGroupPerson.findMany({
    distinct: ["personId"],
    select: { personId: true },
    where: { leads: true, person: { leftOn: null } },
  });

  await prisma.$transaction((tx) =>
    oweMessages(tx, {
      about: monday.toISOString().slice(0, "2026-01-15".length),
      kind: "leadWeek",
      notBefore: now,
      personIds: leads.map(({ personId }) => personId),
    }),
  );
}
