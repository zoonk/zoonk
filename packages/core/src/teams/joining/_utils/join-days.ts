import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { matching } from "../../access/matching";
import { systemDb } from "../../access/system-db";
import { readToday } from "../../people/_utils/read-today";
import { withoutDays } from "./without-days";

type Company = { now: Date; organizationId: string };

/** A card's month goes on in Stripe until the hour it was bought at, and by then all of its days are over. */
async function findFirstDay(
  tx: TransactionClient,
  { now, organizationId }: Company,
): Promise<{ firstDay: Date; today: Date }> {
  const [plan, { timeZone, today }] = await Promise.all([
    findLivePlan(tx, { now, organizationId, product: "teams" }),
    readToday(systemDb(tx, organizationId), now),
  ]);

  if (!plan) {
    return { firstDay: today, today };
  }

  const { endsAt, startsAt } = getPlanMonth(plan, now);
  const [start, end] = [startsAt, endsAt].map((date) => getDateInTimeZone({ date, timeZone }));
  return { firstDay: (end && end <= today ? end : start) ?? today, today };
}

/**
 * Call it once `goneId` left. In the month that's going on, a day both entries were there is one person's day. A month
 * that's over stays as it was, on a bill or about to be, so what both had of it stays with the entry that ended.
 */
export async function joinDays(
  tx: TransactionClient,
  { goneId, keptId, now, organizationId }: Company & { goneId: string; keptId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  const [{ firstDay, today }, gone, kept] = await Promise.all([
    findFirstDay(tx, { now, organizationId }),
    db.query.teamsStays.findMany({ where: { personId: goneId } }),
    db.query.teamsStays.findMany({ orderBy: { fromDay: "desc" }, where: { personId: keptId } }),
  ]);

  if (gone.length === 0) {
    return;
  }

  const theirs = kept.map(({ fromDay, toDay }) => ({
    from: latest(fromDay, firstDay),
    to: toDay ?? today,
  }));

  const [last] = kept;

  const joined = gone.flatMap(({ createdAt, fromDay, toDay }) =>
    withoutDays({ from: fromDay, to: toDay ?? today }, theirs).map(({ from, to }) => ({
      createdAt,
      fromDay: from,
      // The stay that began last says whether somebody's there, so nothing goes after it.
      personId: !last || from < last.fromDay ? keptId : goneId,
      toDay: to,
    })),
  );

  await db.delete(tables.teamsStays).where(matching.teamsStays({ personId: goneId }));

  if (joined.length > 0) {
    await db.insert(tables.teamsStays).values(joined);
  }
}
