import "server-only";
import { type TransactionClient, desc } from "@zoonk/db";
import { z } from "zod";
import { systemDb } from "../../access/system-db";

export const handedOver = z.object({ day: z.iso.date().nullable() });

/** The last day somebody had when the company became theirs, which is off since. Null when they had none. */
export async function readLastDayBefore(
  tx: TransactionClient,
  { organizationId, personId }: { organizationId: string; personId: string },
): Promise<Date | null> {
  const entry = await systemDb(tx, organizationId).query.teamsHistories.findFirst({
    columns: { before: true },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { aboutId: personId, what: "handOver" },
  });

  const day = handedOver.safeParse(entry?.before).data?.day;
  return day ? new Date(day) : null;
}
