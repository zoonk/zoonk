import "server-only";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { splitEvenly } from "@zoonk/utils/split-evenly";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { getSchoolDay } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { countStudents } from "../people/count-students";
import { readPlans } from "../plans/find-plans";
import { type MonthlyUse, addMonth, readMonthlyUse } from "./monthly-use";

/** Long enough to count a plan's last days after it ended. */
const COUNTED_AFTER_END_DAYS = 31;

/** Every school with a plan of its own or its network's. A teacher alone isn't counted. */
export async function listSchoolsToCount(now: Date): Promise<string[]> {
  const everyPlan = await db
    .selectDistinct({ referenceId: tables.subscriptions.referenceId })
    .from(tables.subscriptions)
    .where(matching.subscriptions({ plan: { in: [...CONTRACT_PLANS.schools] } }));

  const plans = await readPlans({
    now,
    organizationIds: everyPlan.map(({ referenceId }) => referenceId),
  });

  const since = new Date(now.getTime() - COUNTED_AFTER_END_DAYS * MS_PER_DAY);

  const signers = plans
    .filter(({ endsAt, startsAt }) => startsAt <= now && (endsAt === null || endsAt > since))
    .map(({ referenceId }) => referenceId);

  const schools = await db.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: {
      OR: [{ id: { in: [...signers] } }, { parentId: { in: [...signers] } }],
      kind: { ne: "network" },
    },
  });

  return schools.map(({ id }) => id);
}

/**
 * How much a school used this month, as numbers our team may see. It counts inside the school and keeps only
 * the counts outside, so nobody reads a child's record to know them. Counting again replaces the month's.
 */
async function countSchoolUse({ now, schoolId }: { now: Date; schoolId: string }): Promise<void> {
  // Run just after midnight, so on the 1st this closes the month that ended.
  const yesterday = new Date(now.getTime() - MS_PER_DAY);

  const counted = await workInSchool(
    schoolId,
    async ({ db: client, school }): Promise<MonthlyUse> => {
      const { timeZone } = school;
      const day = getSchoolDay({ now: yesterday, timeZone });
      const firstDay = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
      const nextDay = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 1));
      const from = getStartOfLocalDay({ localDate: firstDay, timeZone });
      const to = getStartOfLocalDay({ localDate: nextDay, timeZone });

      // One transaction has one connection, so these take turns.
      const students = await countStudents(client, { now: yesterday, school });

      const attendance = await client.$count(
        tables.attendanceRolls,
        matching.attendanceRolls({ day: { gte: firstDay, lt: nextDay } }),
      );

      const work = await client.$count(
        tables.works,
        matching.works({ finishedAt: { gte: from, lt: to } }),
      );

      const messages = await client.$count(
        tables.messageDeliveries,
        matching.messageDeliveries({ createdAt: { gte: from, lt: to } }),
      );

      return {
        attendance,
        messages,
        month: firstDay.toISOString().slice(0, "YYYY-MM".length),
        students,
        work,
      };
    },
  );

  if (!counted) {
    return;
  }

  const { monthlyUse } = foundRow(
    await db.query.schools.findFirst({ columns: { monthlyUse: true }, where: { id: schoolId } }),
  );

  foundRow(
    await db
      .update(tables.schools)
      .set({ monthlyUse: addMonth(readMonthlyUse(monthlyUse), counted) })
      .where(eq(tables.schools.id, schoolId))
      .returning({ id: tables.schools.id }),
  );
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
