import "server-only";
import { db, desc, foundRow } from "@zoonk/db";
import { addDays, daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type SystemDb, systemDb } from "../access/system-db";
import { type MessageGiven } from "../messages/message-facts";
import { CLOCK, oweMessage, readClock } from "../messages/owe-message";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { getPersonDay } from "../required/_utils/today";
import { isWorkingDay } from "../work/_utils/days";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";
import { findPlaces } from "./_utils/find-who";
import { addWorkingDays } from "./_utils/month-days";
import { isOver, readMonth } from "./_utils/read-month";
import { listForNewPeople } from "./for-new-people";

type OneCompany = { now: Date; organizationId: string };

const AHEAD_DAYS = 10;

export async function prepareFirstDays({ now, organizationId }: OneCompany): Promise<void> {
  const client = systemDb(db, organizationId);
  const { today } = await readToday(client, now);

  const people = await client.query.teamsPeople.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: {
      NOT: { stays: { toDay: { isNull: true } } },
      approvedAt: { isNotNull: true },
      firstDay: { gt: today, lte: addDays(today, AHEAD_DAYS) },
      leftOn: { isNull: true },
    },
  });

  await chunk(people, GIVE_LOT).reduce<Promise<unknown>>(async (earlier, lot) => {
    await earlier;

    return db.transaction((tx) =>
      giveMissing(tx, { now, organizationId, personIds: lot.map(({ id }) => id) }),
    );
  }, Promise.resolve());
}

async function findWhoToTell({ now, organizationId }: OneCompany): Promise<string[]> {
  const client = systemDb(db, organizationId);
  const { today } = await readToday(client, now);

  const works = await client.query.teamsWorks.findMany({
    where: {
      OR: [
        { dueOn: { eq: today } },
        { createdAt: { gt: new Date(now.getTime() - MS_PER_DAY) }, dueOn: { gt: today } },
      ],
      assignment: { pathId: { isNotNull: true } },
      doneOn: { isNull: true },
      kind: { in: ["meeting", "task"] },
      person: { leftOn: { isNull: true } },
    },
    with: { assignment: { columns: { checkerId: true, pathId: true } } },
  });

  const places = await findPlaces(client, works);

  const told = works.flatMap(({ dueOn, id }) => {
    const { given, who } = places.get(id) ?? {};
    const isForToday = Number(dueOn) === Number(today);
    return who && (isForToday || given?.row.thing.day === 0) ? [who.id] : [];
  });

  return [...new Set(told)];
}

async function findMeetings({ now, organizationId }: OneCompany) {
  const client = systemDb(db, organizationId);
  const { today: companyDay } = await readToday(client, now);

  const people = await client.query.teamsPeople.findMany({
    where: {
      buddyId: { isNotNull: true },
      leftOn: { isNull: true },
      stays: { toDay: { isNull: true } },
      ...hereOn(companyDay),
    },
    with: { ...CLOCK.with, buddy: { ...CLOCK } },
  });

  return people.flatMap(({ buddy, buddyUntil, id }) => {
    if (!buddy || buddy.leftOn) {
      return [];
    }

    const { hours, timeZone } = readClock(buddy);
    const today = getDateInTimeZone({ date: now, timeZone });
    const daysBack = daysBetween(addWorkingDays(today, -1, hours.days), today);

    const opensWeek =
      isWorkingDay(today, hours.days) && (daysBack > 1 || hours.days.length === DAYS_PER_WEEK);

    const isOn = !buddyUntil || buddyUntil >= today;

    return opensWeek && isOn ? [{ about: id, personId: buddy.id }] : [];
  });
}

/**
 * One message to each person who has something to make ready, to meet for or to answer, and one a week to
 * each buddy.
 */
export async function oweNewPeopleNotes(company: OneCompany): Promise<void> {
  const { now, organizationId } = company;
  const { today } = await readToday(systemDb(db, organizationId), now);
  const [told, meetings] = await Promise.all([findWhoToTell(company), findMeetings(company)]);

  await db.transaction(async (tx) => {
    await Promise.all([
      ...told.map((personId) =>
        oweMessage(tx, { about: toIsoDay(today), kind: "newPeople", notBefore: now, personId }),
      ),
      ...meetings.map((meeting) => oweMessage(tx, { ...meeting, kind: "buddy", notBefore: now })),
    ]);
  });
}

export type FirstMonthFacts = { by: string | null; startsOn: Date };

export type NewPeopleFacts = { items: { name: string; title: string }[] };

export type BuddyFacts = { name: string };

export async function readFirstMonth({
  db: client,
  now,
  person,
}: MessageGiven<SystemDb>): Promise<FirstMonthFacts | null> {
  const company = foundRow(await client.query.teamsCompanies.findFirst());
  const today = getPersonDay({ company, now, person });

  const [month, giving] = await Promise.all([
    readMonth(client, { personId: person.id, today }),
    client.query.teamsAssignments.findFirst({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        pathId: { isNotNull: true },
        stoppedAt: { isNull: true },
        targets: { personId: person.id },
      },
      with: { givenBy: { columns: { name: true } } },
    }),
  ]);

  return month && !isOver(month, today)
    ? { by: giving?.givenBy?.name ?? null, startsOn: month.startsOn }
    : null;
}

/** Read as it leaves, so what somebody already did isn't in it. */
export async function readNewPeople({
  db: client,
  now,
  person,
}: MessageGiven<SystemDb>): Promise<NewPeopleFacts | null> {
  const company = foundRow(await client.query.teamsCompanies.findFirst());

  const rows = await listForNewPeople(client, {
    personId: person.id,
    runs: person.role === "runs" || person.role === "owns",
    today: getPersonDay({ company, now, person }),
  });

  return rows.length > 0
    ? { items: rows.map(({ personName, title }) => ({ name: personName, title })) }
    : null;
}

export async function readBuddy({
  db: client,
  message: { about },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<BuddyFacts | null> {
  const { today } = await readToday(client, now);

  const found = await client.query.teamsPeople.findFirst({
    where: { buddyId: person.id, id: about, leftOn: { isNull: true }, ...hereOn(today) },
  });

  return found ? { name: found.name } : null;
}
