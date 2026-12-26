import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";
import { endStays } from "./stays";

/** Writes what every door says already: whoever's last day passed has left. What they held goes to somebody else. */
export async function endPassedDays(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  const client = systemDb(tx, organizationId);

  // Whoever left has no last day anymore.
  const ahead = await client.query.teamsPeople.findMany({
    columns: { id: true, leavesOn: true },
    where: { leavesOn: { isNotNull: true } },
  });

  // Nobody is in a company that was deleted, or in one of Brands, and neither has a calendar.
  if (ahead.length === 0) {
    return;
  }

  const { today } = await readToday(client, now);
  const passed = ahead.filter(({ leavesOn }) => leavesOn && leavesOn < today);
  const byDay = Map.groupBy(passed, ({ leavesOn }) => leavesOn?.getTime());

  await inTurn(byDay.values(), (people) =>
    endStays(tx, {
      now,
      organizationId,
      personIds: people.map(({ id }) => id),
      setAhead: people[0]?.leavesOn ?? undefined,
    }),
  );
}
