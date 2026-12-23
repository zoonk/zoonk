import "server-only";
import { type Grant } from "./grants";
import { type SchoolsDb } from "./in-schools";
import { type FoundTarget } from "./targets";

/**
 * Whether the reason someone may do this still stands, kept as it is until the change is saved. So ending a
 * role waits for the write that began before it, and no write begins after it.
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
    const roles = await db.$queryRaw<unknown[]>`
      SELECT id FROM school_roles WHERE id = ${grant.from.roleId}::uuid
        AND (ends_at IS NULL OR ends_at > (clock_timestamp() AT TIME ZONE 'UTC')) FOR SHARE`;

    return roles.length > 0;
  }

  if (grant.audience === "recipient") {
    const guardians = await db.$queryRaw<unknown[]>`
      SELECT id FROM guardians WHERE adult_id = ${grant.personId}::uuid AND child_id = ${target.personId}::uuid
        AND (may_see OR gets_messages) FOR SHARE`;

    return target.personId === null || guardians.length > 0;
  }

  if (grant.audience === "family") {
    const guardians = await db.$queryRaw<unknown[]>`
      SELECT id FROM guardians WHERE id = ${grant.from.guardianId}::uuid AND may_see FOR SHARE`;

    return guardians.length > 0;
  }

  const enrollments = await db.$queryRaw<unknown[]>`
    SELECT id FROM enrollments WHERE id = ANY (${grant.from.enrollmentIds}::uuid[])
      AND (ends_on IS NULL OR ends_on >= ${day}::date) FOR SHARE`;

  return enrollments.length > 0;
}
