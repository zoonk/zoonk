import "server-only";
import { db, tables } from "@zoonk/db";
import { daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getHourInTimeZone } from "@zoonk/utils/time-zone";
import { inTurn } from "../../_utils/in-turn";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { findWhoAnswers } from "../joining/_utils/people-who-answer";
import { hasLateLanguage } from "../languages/language-on-its-way";
import { oweMessages } from "../messages/owe-message";
import { toTeachAbout } from "../messages/read-work-messages";
import { IN_NO_MONTH } from "../path/_utils/in-a-month";
import { readToday } from "../people/_utils/read-today";
import { comeBack } from "../people/away";
import { forgetWhoLeft } from "../people/forget-who-left";
import { keepOwned } from "../people/keep-owned";
import { isTheirTurn } from "../work/_utils/list-needs";
import { notExcusedOn } from "../work/_utils/not-excused";
import { listWorkNeeds, readOpenWorks } from "../work/_utils/open-works";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";
import { TAKEN_AS_IT_IS } from "../writing/law-courses";

/** Before anybody starts, so what's new is there with their coffee. */
const DAY_STARTS_AT = 4;

const TWO_DAYS = 2;
const REMIND_DAYS: ReadonlySet<number> = new Set([DAYS_PER_WEEK, TWO_DAYS]);

const LOOK_AHEAD_DAYS = 9;
const MONDAY = 1;
const BACK_AT_ONCE = 5;

type OneCompany = { now: Date; organizationId: string };

/**
 * A closed company only has whoever leaves it: last days still end there, and what people answered there still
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
 * Whoever's last day passed is out, and what was their own goes 30 days after they left. What the company knows of them
 * stays.
 */
export async function closeLastDays(company: OneCompany): Promise<void> {
  await keepOwned(company.organizationId);
  await db.transaction((tx) => forgetWhoLeft(tx, company));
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

/**
 * Giving to many people can stop halfway, so what was given or changed lately is looked at again too. A law's course of
 * ours can come any day, so whether everybody has it is looked at every day. So is whether they were told.
 */
export async function listRenewalLots({ now, organizationId }: OneCompany): Promise<string[][]> {
  const client = systemDb(db, organizationId);

  const [lately, again, ends, untold, isLate, people] = await Promise.all([
    client.$count(
      tables.teamsAssignments,
      matching.teamsAssignments({
        stoppedAt: { isNull: true },
        updatedAt: { gte: new Date(now.getTime() - TWO_DAYS * MS_PER_DAY) },
      }),
    ),
    client.$count(
      tables.teamsAssignments,
      matching.teamsAssignments({
        OR: [{ everyMonths: { isNotNull: true } }, { training: TAKEN_AS_IT_IS }],
        stoppedAt: { isNull: true },
      }),
    ),
    client.$count(
      tables.teamsProofs,
      matching.teamsProofs({
        OR: [{ cardId: { isNotNull: true } }, { validUntil: { isNotNull: true } }],
      }),
    ),
    client.$count(
      tables.teamsWorks,
      matching.teamsWorks({ doneOn: { isNull: true }, toldAt: { isNull: true } }),
    ),
    hasLateLanguage(client, now),
    client.query.teamsPeople.findMany({
      columns: { id: true },
      orderBy: { id: "asc" },
      where: { leftOn: { isNull: true }, stays: { toDay: { isNull: true } } },
    }),
  ]);

  if (lately + again + ends + untold === 0 && !isLate) {
    return [];
  }

  return Array.from({ length: Math.ceil(people.length / GIVE_LOT) }, (_, index) =>
    people.slice(index * GIVE_LOT, (index + 1) * GIVE_LOT).map(({ id }) => id),
  );
}

export async function renew(company: OneCompany & { personIds: string[] }): Promise<void> {
  await db.transaction((tx) => giveMissing(tx, company));
}

type Teaching = { dueOn: Date; personId: string; trainingId: string };

/** Whoever leads each of them, or whoever runs the company for somebody nobody leads. */
async function oweTeachers(
  { now, organizationId }: OneCompany,
  classes: readonly Teaching[],
): Promise<void> {
  if (classes.length === 0) {
    return;
  }

  const client = systemDb(db, organizationId);

  const [teams, runners] = await Promise.all([
    client.query.teamsGroupPeople.findMany({
      columns: { personId: true },
      where: { personId: { in: classes.map(({ personId }) => personId) } },
      with: {
        group: {
          with: {
            people: {
              columns: { personId: true },
              where: { leads: true, person: { leftOn: { isNull: true } } },
            },
          },
        },
      },
    }),
    findWhoAnswers(client, null),
  ]);

  const teachersOf = (personId: string): string[] => {
    const leads = teams
      .filter((team) => team.personId === personId)
      .flatMap(({ group }) => group.people.map((lead) => lead.personId))
      .filter((id) => id !== personId);

    return leads.length > 0 ? leads : runners;
  };

  const byClass = Map.groupBy(classes, (one) => toTeachAbout(one));

  await db.transaction((tx) =>
    inTurn(byClass, ([about, them]) =>
      oweMessages(tx, {
        about,
        kind: "toTeach",
        notBefore: now,
        personIds: [...new Set(them.flatMap(({ personId }) => teachersOf(personId)))],
      }),
    ),
  );
}

/**
 * One message for each day somebody has things due, however many. Nothing on the day they were given it. What only a
 * person can teach is said to whoever teaches it.
 */
export async function oweReminders({ now, organizationId }: OneCompany): Promise<void> {
  const client = systemDb(db, organizationId);
  const { timeZone, today } = await readToday(systemDb(db, organizationId), now);

  const works = await client.query.teamsWorks.findMany({
    columns: { dueOn: true, id: true, kind: true, toldAt: true, trainingId: true },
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

  const due = works.flatMap(({ dueOn, id, kind, person, toldAt, trainingId }) => {
    const theirDay = getDateInTimeZone({ date: now, timeZone: person.timeZone ?? timeZone });

    return dueOn && REMIND_DAYS.has(daysBetween(theirDay, dueOn))
      ? [{ dueOn, id, isTold: toldAt !== null, kind, personId: person.id, trainingId }]
      : [];
  });

  const open = await readOpenWorks(client, {
    now,
    tx: db,
    workIds: due.flatMap(({ id, kind }) => (kind === "training" ? [id] : [])),
  });

  const needsOf = new Map(open.map((one) => [one.work.id, listWorkNeeds(one)]));

  // The first they hear of something is its own message, which says its day.
  const theirs = due.filter(({ id, isTold }) => isTold && isTheirTurn(needsOf.get(id) ?? ["tick"]));

  await db.transaction((tx) =>
    Promise.all(
      [...Map.groupBy(theirs, ({ dueOn }) => toIsoDay(dueOn))].map(([about, them]) =>
        oweMessages(tx, {
          about,
          kind: "dueSoon",
          notBefore: now,
          personIds: [...new Set(them.map(({ personId }) => personId))],
        }),
      ),
    ),
  );

  await oweTeachers(
    { now, organizationId },
    due.flatMap(({ dueOn, id, personId, trainingId }) =>
      trainingId && needsOf.get(id)?.includes("inPerson") ? [{ dueOn, personId, trainingId }] : [],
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
