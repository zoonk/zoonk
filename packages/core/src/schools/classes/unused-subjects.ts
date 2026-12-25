import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { liveRole } from "../roles/role-rules";

/** Of these subjects, the ones that hold nothing a school's record needs. */
export async function listUnusedSubjects(db: SchoolsDb, ids: readonly string[]): Promise<string[]> {
  const unused = await db.query.classSubjects.findMany({
    columns: { id: true },
    where: {
      assignments: false,
      columns: false,
      id: { in: [...ids] },
      results: false,
      rolls: false,
      sessions: false,
    },
  });

  return unused.map(({ id }) => id);
}

/** The ones that can also leave their class, since nobody was given them to teach. */
export async function listRemovableSubjects({
  db,
  ids,
  now,
}: {
  db: SchoolsDb;
  ids: readonly string[];
  now: Date;
}): Promise<Set<string>> {
  const unused = await listUnusedSubjects(db, ids);

  const taught = await db.query.schoolRoles.findMany({
    columns: { classSubjectId: true },
    where: { ...liveRole(now), classSubjectId: { in: unused } },
  });

  const isTaught = new Set(taught.map(({ classSubjectId }) => classSubjectId));
  return new Set(unused.filter((id) => !isTaught.has(id)));
}
