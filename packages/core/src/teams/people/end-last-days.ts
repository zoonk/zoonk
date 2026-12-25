import "server-only";
import { db } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";
import { endStays } from "./stays";

/**
 * By day. An owner goes alone, since the last one can't leave and would hold back everybody who leaves with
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
  const { today } = await readToday(client, now);

  const leaving = await client.query.teamsPeople.findMany({
    columns: { id: true, leavesOn: true, role: true },
    orderBy: { id: "asc" },
    where: { leavesOn: { lt: today }, leftOn: { isNull: true } },
  });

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
