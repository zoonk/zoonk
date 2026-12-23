import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { everyCompanyDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { CLOCK, oweMessages, readClock } from "../messages/owe-message";
import { getWorkingMomentBefore } from "../messages/working-hours";
import { openWaitingStays } from "../people/stays";

/** Lets in everybody at a company who waited for its plan or for a first day that came, a lot at a time. */
export async function letWaitingIn(organizationId: string): Promise<number> {
  const opened = await prisma.$transaction((tx) =>
    openWaitingStays(tx, { now: new Date(), organizationId }),
  );

  return opened === 0 ? 0 : opened + (await letWaitingIn(organizationId));
}

async function keepPaid(organizationIds: readonly string[], now: Date): Promise<string[]> {
  const live = await Promise.all(
    organizationIds.map((organizationId) => hasLivePlan(organizationId, { now })),
  );

  return organizationIds.filter((_, index) => live[index]);
}

/** Companies where somebody's first day came, for the run that starts with each day. */
export async function listCompaniesToOpen(now: Date): Promise<string[]> {
  const people = await everyCompanyDb(prisma).teamsPerson.findMany({
    distinct: ["organizationId"],
    select: { organizationId: true },
    where: {
      OR: [{ firstDay: null }, { firstDay: { lte: toUTCMidnight(now) } }],
      approvedAt: { not: null },
      company: { closedAt: null },
      leftOn: null,
      stays: { none: { toDay: null } },
    },
  });

  // Without a plan they wait for it, and whoever starts one lets them in.
  return keepPaid(
    people.map(({ organizationId }) => organizationId),
    now,
  );
}

/** Invitations start leaving this long before a first day, enough for the working day before a holiday week. */
const AHEAD_DAYS = 10;
const MOST_AT_ONCE = 5000;

/** What an invitation is about, the same for everybody: each person gets the first one once. */
const FIRST_INVITATION = "start";

/** Who still has no way in: on a list with an email, no account there and no invitation. */
const UNINVITED = {
  approvedAt: { not: null },
  company: { closedAt: null },
  email: { not: null },
  leftOn: null,
  messages: { none: { kind: "invite" } },
  userId: null,
};

/** Whoever starts soon, at the companies that can let them in when the day comes. */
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
 * Owes their way in to everybody who has none: at once to whoever works there already, and the working morning
 * before to whoever starts later. Nobody is written to before the company can let them in.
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
