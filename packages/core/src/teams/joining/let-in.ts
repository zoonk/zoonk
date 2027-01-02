import "server-only";
import { type Filter, asc, db, tables } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { everyCompanyDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { CLOCK, oweMessages, readClock } from "../messages/owe-message";
import { FIRST_INVITATION } from "../messages/way-in";
import { getWorkingMomentBefore } from "../messages/working-hours";
import { shareCompany } from "../people/_utils/lock-company";
import { getCompanyDay } from "../required/_utils/today";

async function keepPaid(organizationIds: readonly string[], now: Date): Promise<string[]> {
  const live = await Promise.all(
    organizationIds.map((organizationId) => hasLivePlan(organizationId, { now })),
  );

  return organizationIds.filter((_, index) => live[index]);
}

export async function listCompaniesToOpen(now: Date): Promise<string[]> {
  // The nearest first day of each company, since tomorrow in London is already today in Tokyo.
  const people = await everyCompanyDb(db).query.teamsPeople.findMany({
    columns: { firstDay: true, organizationId: true },
    orderBy: (row, { sql }) => [asc(row.organizationId), sql`${row.firstDay} asc nulls first`],
    where: {
      NOT: { stays: { toDay: { isNull: true } } },
      approvedAt: { isNotNull: true },
      company: { closedAt: { isNull: true } },
      leftOn: { isNull: true },
    },
    with: { company: { columns: { timeZone: true } } },
  });

  return keepPaid(
    people
      .filter(({ organizationId }, index) => organizationId !== people[index - 1]?.organizationId)
      .filter(({ company, firstDay }) => !firstDay || firstDay <= getCompanyDay(company, now))
      .map(({ organizationId }) => organizationId),
    now,
  );
}

/** Enough for the working day before a holiday week. */
const AHEAD_DAYS = 10;
const MOST_AT_ONCE = 5000;

const UNINVITED = {
  NOT: { messages: { kind: "invite" } },
  approvedAt: { isNotNull: true },
  company: { closedAt: { isNull: true } },
  leftOn: { isNull: true },
  userId: { isNull: true },
} satisfies Filter<"teamsPeople">;

async function findStarting(now: Date) {
  const everywhere = everyCompanyDb(db);

  const where = {
    ...UNINVITED,
    NOT: { OR: [UNINVITED.NOT, { stays: { toDay: { isNull: true } } }] },
    firstDay: { gt: toUTCMidnight(now), lte: new Date(now.getTime() + AHEAD_DAYS * MS_PER_DAY) },
  } satisfies Filter<"teamsPeople">;

  const companies = await everywhere.$groups(
    tables.teamsPeople,
    { by: ["organizationId"] },
    matching.teamsPeople(where),
  );

  const paid = await keepPaid(
    companies.map(({ organizationId }) => organizationId),
    now,
  );

  const people = await everywhere.query.teamsPeople.findMany({
    ...CLOCK,
    limit: MOST_AT_ONCE,
    orderBy: (row) => [asc(row.firstDay), asc(row.id)],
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
    everyCompanyDb(db).query.teamsPeople.findMany({
      limit: MOST_AT_ONCE,
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { ...UNINVITED, stays: { toDay: { isNull: true } } },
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
      db.transaction(async (tx) => {
        const [first] = people;

        if (!first) {
          return;
        }

        // Everybody was found before this: a company deleted since has nobody left to write to.
        await shareCompany(tx, first.person.organizationId);

        await oweMessages(tx, {
          about: FIRST_INVITATION,
          kind: "invite",
          notBefore: first.notBefore,
          personIds: people.map(({ person }) => person.id),
        });
      }),
    ),
  );

  return due.length;
}
