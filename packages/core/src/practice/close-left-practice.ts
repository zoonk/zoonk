import "server-only";
import { prisma } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { ownDb } from "../teams/access/own-db";
import { everyCompanyDb, systemDb } from "../teams/access/system-db";
import { shareOwnStay } from "../teams/people/_utils/lock-company";
import { closeRun } from "./_utils/close-run";
import { readRun } from "./practice-run";

const MOST_A_DAY = 1000;

type LeftRun = Pick<TeamsRow<"PracticeRun">, "id" | "organizationId" | "updatedAt" | "userId">;

async function closeLeft({ left, now }: { left: LeftRun; now: Date }): Promise<number> {
  const { id, organizationId, updatedAt, userId } = left;

  return prisma.$transaction(async (tx) => {
    await shareOwnStay(tx, { organizationId, userId });
    const system = systemDb(tx, organizationId);

    // Whoever came back to it since is in it, and stays in it.
    const { count } = await system.practiceRun.updateMany({
      data: { updatedAt: now },
      where: { endedAt: null, id, updatedAt },
    });

    if (count === 0) {
      return 0;
    }

    const person = await system.teamsPerson.findFirst({ where: { leftOn: null, userId } });

    // Somebody who left, or a visitor, has nothing given for it to finish.
    const db = ownDb(tx, {
      organizationId,
      personId: person?.id ?? userId,
      role: person?.role ?? "learns",
      userId,
    });

    // It ended the day they last said something, not the day this found it.
    await closeRun({
      db,
      ending: "dropped",
      now: updatedAt,
      open: await readRun(db, id),
      organizationId,
      tx,
    });

    return 1;
  });
}

/**
 * Closes what somebody left by closing the page and hasn't touched for a day. Four lines count as practiced, as when
 * they press End, so a course never waits for something they did.
 */
export async function closeLeftPractice({ now }: { now: Date }): Promise<number> {
  const dayAgo = { lt: new Date(now.getTime() - MS_PER_DAY) };

  const runs = await everyCompanyDb(prisma).practiceRun.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, organizationId: true, updatedAt: true, userId: true },
    take: MOST_A_DAY,
    where: { createdAt: dayAgo, endedAt: null, updatedAt: dayAgo },
  });

  const errors: Error[] = [];
  let closed = 0;

  for (const left of runs) {
    // oxlint-disable-next-line no-await-in-loop -- One small write at a time, so nobody practicing waits.
    const { data, error } = await safeAsync(() => closeLeft({ left, now }));

    if (error) {
      errors.push(error);
    }

    closed += data ?? 0;
  }

  if (errors.length > 0) {
    throw new AggregateError(errors, `${errors.length} practices somebody left couldn't be closed`);
  }

  return closed;
}
