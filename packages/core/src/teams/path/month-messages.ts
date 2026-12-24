import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type SystemDb, systemDb } from "../access/system-db";
import { type MessageGiven } from "../messages/message-facts";
import { CLOCK, oweMessage, readClock } from "../messages/owe-message";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { toIsoDay } from "../required/_utils/today";
import { addDays, daysBetween } from "../work/_utils/days";
import { getPersonDay } from "../work/_utils/open-works";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";
import { findPlaces } from "./_utils/find-who";
import { addWorkingDays } from "./_utils/month-days";
import { isOver, readMonth } from "./_utils/read-month";
import { listForNewPeople } from "./for-new-people";

type OneCompany = { now: Date; organizationId: string };

/** The invitation leaves this long before a first day too. */
const AHEAD_DAYS = 10;

const DAYS_IN_WEEK = 7;

/** Two weeks before somebody starts, whoever makes their place ready has it on their list. */
export async function prepareFirstDays({ now, organizationId }: OneCompany): Promise<void> {
  const db = systemDb(prisma, organizationId);
  const { today } = await readToday(db, now);

  const people = await db.teamsPerson.findMany({
    orderBy: [{ firstDay: "asc" }, { id: "asc" }],
    select: { id: true },
    take: GIVE_LOT,
    where: {
      approvedAt: { not: null },
      firstDay: { gt: today, lte: addDays(today, AHEAD_DAYS) },
      leftOn: null,
      stays: { none: { toDay: null } },
    },
  });

  await prisma.$transaction((tx) =>
    giveMissing(tx, { now, organizationId, personIds: people.map(({ id }) => id) }),
  );
}

/** What's for today, and what came to be there since yesterday for somebody who hasn't started. */
async function findWhoToTell({ now, organizationId }: OneCompany): Promise<string[]> {
  const db = systemDb(prisma, organizationId);
  const { today } = await readToday(db, now);

  const works = await db.teamsWork.findMany({
    include: { assignment: { select: { checkerId: true, pathId: true } } },
    where: {
      OR: [
        { dueOn: today },
        { createdAt: { gt: new Date(now.getTime() - MS_PER_DAY) }, dueOn: { gt: today } },
      ],
      assignment: { pathId: { not: null } },
      doneOn: null,
      kind: { in: ["meeting", "task"] },
      person: { leftOn: null },
    },
  });

  const places = await findPlaces(db, works);

  const told = works.flatMap(({ dueOn, id }) => {
    const { given, who } = places.get(id) ?? {};
    const isForToday = Number(dueOn) === Number(today);
    return who && (isForToday || given?.row.thing.day === 0) ? [who.id] : [];
  });

  return [...new Set(told)];
}

/** Buddies on the first day of a week they work, until the day somebody said. */
async function findMeetings({ now, organizationId }: OneCompany) {
  const db = systemDb(prisma, organizationId);
  const { today: companyDay } = await readToday(db, now);

  const people = await db.teamsPerson.findMany({
    include: { ...CLOCK, buddy: { include: CLOCK } },
    where: {
      buddyId: { not: null },
      leftOn: null,
      stays: { some: { toDay: null } },
      ...hereOn(companyDay),
    },
  });

  return people.flatMap(({ buddy, buddyUntil, id }) => {
    if (!buddy || buddy.leftOn) {
      return [];
    }

    const { hours, timeZone } = readClock(buddy);
    const today = getDateInTimeZone({ date: now, timeZone });
    const daysBack = daysBetween(addWorkingDays(today, -1, hours.days), today);
    const isWorkingDay = hours.days.includes(today.getUTCDay() || DAYS_IN_WEEK);
    const opensWeek = isWorkingDay && (daysBack > 1 || hours.days.length === DAYS_IN_WEEK);
    const isOn = !buddyUntil || buddyUntil >= today;

    return opensWeek && isOn ? [{ about: id, personId: buddy.id }] : [];
  });
}

/**
 * What new people need from others today: one message to each person who has something to make ready, to meet for or
 * to answer, and one a week to each buddy.
 */
export async function oweNewPeopleNotes(company: OneCompany): Promise<void> {
  const { now, organizationId } = company;
  const { today } = await readToday(systemDb(prisma, organizationId), now);
  const [told, meetings] = await Promise.all([findWhoToTell(company), findMeetings(company)]);

  await prisma.$transaction(async (tx) => {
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

/** Null once it's over or was taken back. */
export async function readFirstMonth({
  db,
  now,
  person,
}: MessageGiven<SystemDb>): Promise<FirstMonthFacts | null> {
  const company = await db.teamsCompany.findFirstOrThrow();
  const today = getPersonDay({ company, now, person });

  const [month, giving] = await Promise.all([
    readMonth(db, { personId: person.id, today }),
    db.teamsAssignment.findFirst({
      include: { givenBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      where: { pathId: { not: null }, stoppedAt: null, targets: { some: { personId: person.id } } },
    }),
  ]);

  return month && !isOver(month, today)
    ? { by: giving?.givenBy?.name ?? null, startsOn: month.startsOn }
    : null;
}

/** Read as it leaves, so what somebody already did isn't in it. */
export async function readNewPeople({
  db,
  now,
  person,
}: MessageGiven<SystemDb>): Promise<NewPeopleFacts | null> {
  const company = await db.teamsCompany.findFirstOrThrow();

  const rows = await listForNewPeople(db, {
    personId: person.id,
    runs: person.role === "runs" || person.role === "owns",
    today: getPersonDay({ company, now, person }),
  });

  return rows.length > 0
    ? { items: rows.map(({ personName, title }) => ({ name: personName, title })) }
    : null;
}

export async function readBuddy({
  db,
  message: { about },
  now,
  person,
}: MessageGiven<SystemDb>): Promise<BuddyFacts | null> {
  const { today } = await readToday(db, now);

  const found = await db.teamsPerson.findFirst({
    where: { buddyId: person.id, id: about, leftOn: null, ...hereOn(today) },
  });

  return found && { name: found.name };
}
