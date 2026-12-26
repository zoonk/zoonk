import "server-only";
import { type TeamsWork, db, desc, jsonAt } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { systemDb } from "../access/system-db";

export const excuseSchema = z.object({
  /** Null once the history has no line of it. */
  by: z.string().nullable(),
  until: z.iso.date(),
  why: z.string().nullable(),
});

export function isExcusedOn(day: Date, { excusedUntil }: Pick<TeamsWork, "excusedUntil">): boolean {
  return excusedUntil !== null && excusedUntil >= day;
}

/** For the one it's about, who reads the same words as whoever leads them and an inspector. */
export async function readExcuse({
  organizationId,
  personId,
  today,
  work,
}: {
  organizationId: string;
  personId: string;
  today: Date;
  work: Pick<TeamsWork, "excusedUntil" | "excusedWhy" | "trainingId">;
}): Promise<z.output<typeof excuseSchema> | null> {
  if (!work.excusedUntil || !isExcusedOn(today, work)) {
    return null;
  }

  const written = await systemDb(db, organizationId).query.teamsHistories.findFirst({
    columns: { personName: true },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: {
      RAW: (row) => jsonAt(row.after, ["trainingId"]).eq(work.trainingId ?? ""),
      aboutId: personId,
      what: "excusePerson",
    },
  });

  return {
    by: written?.personName ?? null,
    until: toIsoDay(work.excusedUntil),
    why: work.excusedWhy,
  };
}
