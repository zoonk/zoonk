import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";
import { endStays } from "./stays";

/**
 * Whoever's last day passed is out, by day. An owner goes alone, since the last one can't leave and would hold
 * back everybody who leaves with them.
 */
export async function endLastDays({
  now,
  organizationId,
}: {
  now: Date;
  organizationId: string;
}): Promise<void> {
  const db = systemDb(prisma, organizationId);
  const { today } = await readToday(db, now);

  const leaving = await db.teamsPerson.findMany({
    orderBy: { id: "asc" },
    select: { id: true, leavesOn: true, role: true },
    where: { leavesOn: { lt: today }, leftOn: null },
  });

  const together = Map.groupBy(leaving, ({ id, leavesOn, role }) =>
    role === "owns" ? id : String(leavesOn?.getTime()),
  );

  await [...together.values()].reduce<Promise<void>>(async (earlier, people) => {
    await earlier;

    await prisma.$transaction((tx) =>
      endStays(tx, {
        now,
        organizationId,
        personIds: people.map(({ id }) => id),
        setAhead: people[0]?.leavesOn ?? undefined,
      }),
    );
  }, Promise.resolve());
}
