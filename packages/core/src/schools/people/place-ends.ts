import "server-only";
import { type Enrollment } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";

/** How places ended, for the history to say what a change did to each and for taking it back. */
export const endsSchema = z.array(
  z.object({ endsOn: z.iso.date().nullable(), id: z.string(), whyEnded: z.string().nullable() }),
);

export type End = z.infer<typeof endsSchema>[number];

export function toEnd({
  endsOn,
  id,
  whyEnded,
}: Pick<Enrollment, "endsOn" | "id" | "whyEnded">): End {
  return { endsOn: endsOn ? toIsoDay(endsOn) : null, id, whyEnded };
}

export async function readEnds(
  db: SchoolsDb,
  places: readonly Pick<Enrollment, "id">[],
): Promise<End[]> {
  const ids = places.map(({ id }) => id);
  const rows = await db.query.enrollments.findMany({ where: { id: { in: ids } } });
  return rows.map((row) => toEnd(row));
}
