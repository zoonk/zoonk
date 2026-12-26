import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { matching } from "../../access/matching";
import { systemDb } from "../../access/system-db";
import { readToday } from "../../people/_utils/read-today";
import { findFreeDay, findMonthNow } from "./find-month-now";
import { withoutDays } from "./without-days";

type Company = { now: Date; organizationId: string };

/**
 * Call it once `goneId` left. In the month that's going on, a day both entries were there is one person's day. A month
 * that's over stays as it was, on a bill or about to be, so what both had of it stays with the entry that ended.
 */
export async function joinDays(
  tx: TransactionClient,
  { goneId, keptId, now, organizationId }: Company & { goneId: string; keptId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  const [month, { today }, gone, kept] = await Promise.all([
    findMonthNow(tx, { now, organizationId }),
    readToday(db, now),
    db.query.teamsStays.findMany({ where: { personId: goneId } }),
    db.query.teamsStays.findMany({ orderBy: { fromDay: "desc" }, where: { personId: keptId } }),
  ]);

  if (gone.length === 0) {
    return;
  }

  const firstDay = month?.firstDay ?? (await findFreeDay(tx, { now, organizationId }));

  const theirs = kept.map(({ fromDay, toDay }) => ({
    from: latest(fromDay, firstDay),
    to: toDay ?? today,
  }));

  const [last] = kept;
  const everTheirs = kept.map(({ fromDay, toDay }) => ({ from: fromDay, to: toDay ?? today }));

  const joined = gone.flatMap(({ createdAt, fromDay, toDay }) =>
    withoutDays({ from: fromDay, to: toDay ?? today }, theirs).flatMap((days) => {
      const alone = withoutDays(days, everTheirs);

      return [
        ...alone.map((some) => ({
          ...some,
          // The stay that began last says whether somebody's there, so nothing goes after it.
          personId: !last || some.from < last.fromDay ? keptId : goneId,
        })),
        // A month that's over counted both, so its bill still names both.
        ...withoutDays(days, alone).map((some) => ({ ...some, personId: goneId })),
      ].map(({ from, personId, to }) => ({ createdAt, fromDay: from, personId, toDay: to }));
    }),
  );

  await db.delete(tables.teamsStays).where(matching.teamsStays({ personId: goneId }));

  if (joined.length > 0) {
    await db.insert(tables.teamsStays).values(joined);
  }
}
