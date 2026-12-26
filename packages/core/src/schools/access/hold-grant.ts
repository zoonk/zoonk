import "server-only";
import { sql } from "@zoonk/db";
import { type Grant } from "./grants";
import { type SchoolsDb } from "./in-schools";
import { YEAR_ENDED } from "./school-day";
import { type FoundTarget } from "./targets";

/**
 * Whether the reason someone may do this still stands, kept as it is until the change is saved. So ending a
 * role waits for the write that began before it, and no write begins after it.
 *
 * One person's changes take turns here. Sharing the row instead would deadlock two of them that go on to
 * change it, as a parent's own request on their child does.
 */
export async function holdGrant({
  db,
  day,
  grant,
  target,
}: {
  db: SchoolsDb;
  day: Date;
  grant: Grant;
  target: FoundTarget;
}): Promise<boolean> {
  if (grant.audience === "staff") {
    const roles = (
      await db.execute<{ id: string }>(sql`
      SELECT id FROM school_roles WHERE id = ${grant.from.roleId}::uuid
        AND (ends_at IS NULL OR ends_at > (clock_timestamp() AT TIME ZONE 'UTC')) FOR NO KEY UPDATE`)
    ).rows;

    return roles.length > 0;
  }

  if (grant.audience === "recipient") {
    const guardians = (
      await db.execute<{ id: string }>(sql`
      SELECT id FROM guardians WHERE adult_id = ${grant.personId}::uuid
        AND child_id = ANY (${sql.param(target.message?.childIds ?? [])}::uuid[]) 
        AND (may_see OR (gets_messages AND NOT ${target.message?.showsMarks ?? true}::boolean))
      ORDER BY id FOR NO KEY UPDATE`)
    ).rows;

    return guardians.length > 0;
  }

  if (grant.audience === "family") {
    const guardians = (
      await db.execute<{ id: string }>(sql`
      SELECT id FROM guardians WHERE id = ${grant.from.guardianId}::uuid AND may_see FOR NO KEY UPDATE`)
    ).rows;

    return guardians.length > 0;
  }

  const enrollments = (
    await db.execute<{ id: string }>(sql`
    SELECT id FROM enrollments WHERE id = ANY (${sql.param(grant.from.enrollmentIds)}::uuid[])
      AND (ends_on IS NULL OR ends_on >= ${day}::date OR why_ended = ${YEAR_ENDED})
    FOR NO KEY UPDATE`)
  ).rows;

  return enrollments.length > 0;
}
