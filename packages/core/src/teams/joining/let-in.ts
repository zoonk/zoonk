import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { everyCompanyDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { CLOCK, oweMessages, readClock } from "../messages/owe-message";
import { getWorkingMomentBefore } from "../messages/working-hours";
import { getCompanyDay } from "../required/_utils/today";

async function keepPaid(organizationIds: readonly string[], now: Date): Promise<string[]> {
  const live = await Promise.all(
    organizationIds.map((organizationId) => hasLivePlan(organizationId, { now })),
  );

  return organizationIds.filter((_, index) => live[index]);
}

export async function listCompaniesToOpen(now: Date): Promise<string[]> {
  // The nearest first day of each company, since tomorrow in London is already today in Tokyo.
  const people = await everyCompanyDb(prisma).teamsPerson.findMany({
    distinct: ["organizationId"],
    orderBy: [{ organizationId: "asc" }, { firstDay: { nulls: "first", sort: "asc" } }],
    select: { company: { select: { timeZone: true } }, firstDay: true, organizationId: true },
    where: {
      approvedAt: { not: null },
      company: { closedAt: null },
      leftOn: null,
      stays: { none: { toDay: null } },
    },
  });

  return keepPaid(
    people
      .filter(({ company, firstDay }) => !firstDay || firstDay <= getCompanyDay(company, now))
      .map(({ organizationId }) => organizationId),
    now,
  );
}

/** Enough for the working day before a holiday week. */
const AHEAD_DAYS = 10;
const MOST_AT_ONCE = 5000;

const FIRST_INVITATION = "start";

const UNINVITED = {
  approvedAt: { not: null },
  company: { closedAt: null },
  email: { not: null },
  leftOn: null,
  messages: { none: { kind: "invite" } },
  userId: null,
};

async function findStarting(now: Date) {
  const { teamsPerson } = everyCompanyDb(prisma);

  const where = {
    ...UNINVITED,
    firstDay: { gt: toUTCMidnight(now), lte: new Date(now.getTime() + AHEAD_DAYS * MS_PER_DAY) },
    stays: { none: { toDay: null } },
  };

  const companies = await teamsPerson.findMany({
    distinct: ["organizationId"],
    select: { organizationId: true },
    where,
  });

  const paid = await keepPaid(
    companies.map(({ organizationId }) => organizationId),
    now,
  );

  const people = await teamsPerson.findMany({
    include: CLOCK,
    orderBy: [{ firstDay: "asc" }, { id: "asc" }],
    take: MOST_AT_ONCE,
    where: { ...where, organizationId: { in: paid } },
  });

  return people.flatMap(({ firstDay, ...person }) =>
    firstDay
      ? [{ notBefore: getWorkingMomentBefore({ day: firstDay, ...readClock(person) }), person }]
      : [],
  );
}

/**
 * At once to whoever works there already, and the working morning before to whoever starts later. Nobody is
 * written to before the company can let them in.
 */
export async function oweFirstInvitations(now: Date): Promise<number> {
  const [there, starting] = await Promise.all([
    everyCompanyDb(prisma).teamsPerson.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: MOST_AT_ONCE,
      where: { ...UNINVITED, stays: { some: { toDay: null } } },
    }),
    findStarting(now),
  ]);

  const due = [...there.map((person) => ({ notBefore: now, person })), ...starting];

  const together = Map.groupBy(
    due,
    ({ notBefore, person }) => `${person.organizationId}:${notBefore.getTime()}`,
  );

  await Promise.all(
    [...together.values()].map((people) =>
      prisma.$transaction((tx) =>
        oweMessages(tx, {
          about: FIRST_INVITATION,
          kind: "invite",
          notBefore: people[0]?.notBefore,
          personIds: people.map(({ person }) => person.id),
        }),
      ),
    ),
  );

  return due.length;
}
