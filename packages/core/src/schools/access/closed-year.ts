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

/** Before a year is closed, until that's saved. */
export async function waitForChanges(db: SchoolsDb, yearId: string): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${toLock(sql`${yearId}::text`)})::text`);
}

/**
 * Nothing about a class changes once its year has ended, in any area, but what a capability says may still be
 * put right.
 */
export async function refuseClosedYear({
  capability: { inClosedYear },
  db,
  target: { classId },
}: {
  capability: Pick<ChangeCapability, "inClosedYear">;
  db: SchoolsDb;
  target: Pick<FoundTarget, "classId">;
}): Promise<void> {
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
