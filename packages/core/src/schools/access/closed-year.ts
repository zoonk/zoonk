import "server-only";
import { sql } from "@zoonk/db";
import { type ChangeCapability, refuse } from "./define-school-capability";
import { type SchoolsDb } from "./in-schools";
import { type FoundTarget } from "./targets";

/**
 * Whoever closes a year waits for every change of its classes that already began, and the ones after it find it
 * closed. It isn't a lock on the year's own row: some of those changes hold that one for themselves later on.
 */
const toLock = (yearId: ReturnType<typeof sql>) =>
  sql`hashtextextended('school-year-closing:' || ${yearId}, 0)`;

/**
 * Nothing about a class changes once its year has ended, in any area, but what a capability says may still be
 * put right. Asked before anything else is held, so whoever closes a year and whoever changes it wait in one order.
 */
export async function refuseClosedYear({
  capability: { closesYear, inClosedYear },
  db,
  target: { classId, id },
}: {
  capability: Pick<ChangeCapability, "closesYear" | "inClosedYear">;
  db: SchoolsDb;
  target: Pick<FoundTarget, "classId" | "id">;
}): Promise<void> {
  if (closesYear) {
    await db.execute(sql`SELECT pg_advisory_xact_lock(${toLock(sql`${id}::text`)})::text`);
    return;
  }

  if (!classId || inClosedYear) {
    return;
  }

  await db.execute(sql`
    SELECT pg_advisory_xact_lock_shared(${toLock(sql`year_id::text`)})::text
    FROM school_classes WHERE id = ${classId}::uuid`);

  const row = await db.query.schoolClasses.findFirst({
    columns: {},
    where: { id: classId },
    with: { year: { columns: { state: true } } },
  });

  if (row?.year.state === "closed") {
    refuse("yearClosed");
  }
}

/**
 * The same, for classes named in what was sent, since the change itself is about the school. Asked first too, so it
 * waits in the same order.
 */
export async function refuseClosedClasses({
  classIds,
  db,
}: {
  classIds: readonly string[];
  db: SchoolsDb;
}): Promise<void> {
  await db.execute(sql`
    SELECT pg_advisory_xact_lock_shared(${toLock(sql`year_id::text`)})::text
    FROM (
      SELECT DISTINCT year_id FROM school_classes WHERE id = ANY (${sql.param([...classIds])}::uuid[])
      ORDER BY year_id
    ) years`);

  const closed = await db.query.schoolClasses.findFirst({
    columns: { id: true },
    where: { id: { in: [...classIds] }, year: { state: "closed" } },
  });

  if (closed) {
    refuse("yearClosed");
  }
}
