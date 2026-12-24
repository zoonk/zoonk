import "server-only";
import { prisma } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { GIVE_LOT, giveMissing } from "../work/give-missing";
import { comeBack } from "./away";
import { forgetWhoLeft } from "./forget-who-left";
import { endStay, openWaitingStays } from "./stays";

type CompanyDay = { now: Date; organizationId: string };

/** Every company that's open, for the daily run to go through. */
export async function listTeamsCompanies(): Promise<string[]> {
  const companies = await everyCompanyDb(prisma).teamsCompany.findMany({
    orderBy: { organizationId: "asc" },
    select: { organizationId: true },
    where: { closedAt: null },
  });

  return companies.map(({ organizationId }) => organizationId);
}

/** Whose last day passed, and who is back from leave today. */
async function moveWhoeverIsDue({ now, organizationId }: CompanyDay): Promise<void> {
  const today = toUTCMidnight(now);

  const due = await systemDb(prisma, organizationId).teamsPerson.findMany({
    orderBy: { id: "asc" },
    where: {
      OR: [{ leavesOn: { lt: today } }, { awayFrom: { lte: today }, awayUntil: { lte: today } }],
      leftOn: null,
    },
  });

  await due.reduce<Promise<void>>(async (earlier, { id: personId, leavesOn }) => {
    await earlier;

    await prisma.$transaction(async (tx) => {
      await (leavesOn && leavesOn < today
        ? endStay(tx, { day: leavesOn, now, organizationId, personId })
        : comeBack(tx, { now, organizationId, personId }));
    });
  }, Promise.resolve());
}

/**
 * Who comes in and who goes out this morning, before anything is given. True while more people wait to be let
 * in, for whoever runs it to call it again.
 */
export async function movePeopleToday(day: CompanyDay): Promise<boolean> {
  await moveWhoeverIsDue(day);
  await prisma.$transaction((tx) => forgetWhoLeft(tx, day));
  return (await prisma.$transaction((tx) => openWaitingStays(tx, day))) > 0;
}

/**
 * What a new day gives people, such as next year's round, one lot of them at a time. Returns who to go on after,
 * or null once everybody has theirs. A company with no live plan is given nothing new, but for somebody alone.
 */
export async function giveToday({
  after,
  now,
  organizationId,
}: CompanyDay & { after: string | null }): Promise<string | null> {
  const db = systemDb(prisma, organizationId);

  const people = await db.teamsPerson.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    take: GIVE_LOT,
    where: { leftOn: null, stays: { some: { toDay: null } }, ...(after && { id: { gt: after } }) },
  });

  const isAlone = after === null && people.length === 1;

  if (people.length === 0 || (!isAlone && !(await hasLivePlan(organizationId, { now })))) {
    return null;
  }

  await prisma.$transaction((tx) =>
    giveMissing(tx, { now, organizationId, personIds: people.map(({ id }) => id) }),
  );

  return people.length === GIVE_LOT ? (people.at(-1)?.id ?? null) : null;
}
