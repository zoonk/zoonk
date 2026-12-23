import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { splitEvenly } from "@zoonk/utils/split-evenly";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { getSchoolDay, openOn } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { type MonthlyUse, addMonth, readMonthlyUse } from "./monthly-use";

/** Long enough to count a plan's last days after it ended. */
const COUNTED_AFTER_END_DAYS = 31;

/** Every school with a plan of its own or its network's. A teacher alone isn't counted. */
export async function listSchoolsToCount(now: Date): Promise<string[]> {
  const plans = await prisma.subscription.findMany({
    distinct: ["referenceId"],
    select: { referenceId: true },
    where: {
      OR: [
        { periodEnd: null },
        { periodEnd: { gt: new Date(now.getTime() - COUNTED_AFTER_END_DAYS * MS_PER_DAY) } },
        { endedAt: null, provider: "stripe" },
      ],
      periodStart: { lte: now },
      plan: { in: [...CONTRACT_PLANS.schools] },
    },
  });

  const signers = plans.map(({ referenceId }) => referenceId);

  const schools = await prisma.school.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    where: {
      OR: [{ id: { in: signers } }, { parentId: { in: signers } }],
      kind: { not: "network" },
    },
  });

  return schools.map(({ id }) => id);
}

/**
 * How much a school used this month, as numbers our team may see. It counts inside the school and keeps only
 * the counts outside, so nobody reads a child's record to know them. Counting again replaces the month's.
 */
export async function countSchoolUse({
  now,
  schoolId,
}: {
  now: Date;
  schoolId: string;
}): Promise<void> {
  // Run just after midnight, so on the 1st this closes the month that ended.
  const yesterday = new Date(now.getTime() - MS_PER_DAY);

  const counted = await workInSchool(schoolId, async ({ db, school }): Promise<MonthlyUse> => {
    const { timeZone } = school;
    const day = getSchoolDay({ now: yesterday, timeZone });
    const firstDay = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
    const nextDay = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 1));
    const from = getStartOfLocalDay({ localDate: firstDay, timeZone });
    const to = getStartOfLocalDay({ localDate: nextDay, timeZone });

    // One transaction has one connection, so these take turns.
    const students = await db.enrollment.count({
      where: { ...openOn({ now: yesterday, schools: [school] }), kind: "main" },
    });

    const attendance = await db.attendanceRoll.count({
      where: { day: { gte: firstDay, lt: nextDay } },
    });

    const work = await db.work.count({ where: { finishedAt: { gte: from, lt: to } } });

    const messages = await db.messageDelivery.count({
      where: { createdAt: { gte: from, lt: to } },
    });

    return {
      attendance,
      messages,
      month: firstDay.toISOString().slice(0, "YYYY-MM".length),
      students,
      work,
    };
  });

  if (!counted) {
    return;
  }

  const { monthlyUse } = await prisma.school.findUniqueOrThrow({
    select: { monthlyUse: true },
    where: { id: schoolId },
  });

  await prisma.school.update({
    data: { monthlyUse: addMonth(readMonthlyUse(monthlyUse), counted) },
    where: { id: schoolId },
  });
}

const AT_ONCE = 5;

/** A few at a time, since each holds a connection of the pool everybody shares. */
export async function countSchoolsUse({
  now,
  schoolIds,
}: {
  now: Date;
  schoolIds: readonly string[];
}): Promise<void> {
  for (const group of splitEvenly({ items: schoolIds, size: AT_ONCE })) {
    // oxlint-disable-next-line no-await-in-loop -- The next few start when these are done.
    await Promise.all(group.map((schoolId) => countSchoolUse({ now, schoolId })));
  }
}
