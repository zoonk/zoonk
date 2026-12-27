import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { liveRole } from "../roles/role-rules";

/** Whether somebody teaches this very class or subject now, which leading the whole school doesn't make them do. */
export async function teachesIt({
  db,
  now,
  personId,
  target: { classId, classSubjectId },
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  target: { classId: string | null; classSubjectId: string | null };
}): Promise<boolean> {
  if (!classId || !classSubjectId) {
    return false;
  }

  const role = await db.query.schoolRoles.findFirst({
    columns: { id: true },
    where: { AND: [liveRole(now), { OR: [{ classId }, { classSubjectId }] }], personId },
  });

  return role !== undefined;
}
