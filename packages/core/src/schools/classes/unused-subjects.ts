import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { openRole } from "./teachers";

const NONE = { none: {} } as const;

/** Of these subjects, the ones that hold nothing a school's record needs. */
export async function listUnusedSubjects(
  db: Pick<SchoolsDb, "classSubject">,
  ids: readonly string[],
): Promise<string[]> {
  const unused = await db.classSubject.findMany({
    select: { id: true },
    where: {
      assignments: NONE,
      columns: NONE,
      id: { in: [...ids] },
      results: NONE,
      rolls: NONE,
      sessions: NONE,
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

  const taught = await db.schoolRole.findMany({
    select: { classSubjectId: true },
    where: { ...openRole(now), classSubjectId: { in: unused } },
  });

  const isTaught = new Set(taught.map(({ classSubjectId }) => classSubjectId));
  return new Set(unused.filter((id) => !isTaught.has(id)));
}
