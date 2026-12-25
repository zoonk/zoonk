import "server-only";
import { db } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";
import { endStays } from "./stays";

/**
 * Each hour, and before a month is billed, so nobody is on it after the last day somebody set for them. By day. An owner goes alone, since the last one can't leave and would hold back everybody who leaves with
 * them.
 */
export async function endLastDays({
  now,
  organizationId,
}: {
  now: Date;
  organizationId: string;
}): Promise<void> {
  const client = systemDb(db, organizationId);

  const ahead = await client.query.teamsPeople.findMany({
    columns: { id: true, leavesOn: true, role: true },
    orderBy: { id: "asc" },
    where: { leavesOn: { isNotNull: true }, leftOn: { isNull: true } },
  });

  // Nobody is in a company that was deleted, or in one of Brands, and neither has a calendar.
  if (ahead.length === 0) {
    return;
  }

  const { today } = await readToday(client, now);
  const leaving = ahead.filter(({ leavesOn }) => leavesOn && leavesOn < today);

  const together = Map.groupBy(leaving, ({ id, leavesOn, role }) =>
    role === "owns" ? id : String(leavesOn?.getTime()),
  );

  await [...together.values()].reduce<Promise<void>>(async (earlier, people) => {
    await earlier;

    await db.transaction((tx) =>
      endStays(tx, {
        now,
        organizationId,
        personIds: people.map(({ id }) => id),
        setAhead: people[0]?.leavesOn ?? undefined,
      }),
    );
  }, Promise.resolve());
}
