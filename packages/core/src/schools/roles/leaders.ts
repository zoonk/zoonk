import "server-only";
import { type SchoolKind, asc } from "@zoonk/db";
import { type SchoolsDb, inSchools } from "../access/in-schools";
import { type ReadyRole } from "../access/roles";
import { getFullName } from "../day/shown-name";
import { TOWN_ROLE } from "./role-list";
import { liveRole } from "./role-rules";

/**
 * Who runs each kind of place. Our team gives a town's office its first way in, and either of them a principal's. A
 * teacher alone runs their own.
 */
export const LEADER_ROLES = { network: TOWN_ROLE, school: "principal" } as const satisfies Partial<
  Record<SchoolKind, ReadyRole>
>;

/** The adults who run these places, and nobody else of theirs. */
export function listLeaders(db: SchoolsDb, schoolIds: readonly string[]) {
  const now = new Date();

  return db.query.schoolPeople.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      mergedIntoId: { isNull: true },
      roles: { ...liveRole(now), role: { in: Object.values(LEADER_ROLES) } },
      schoolId: { in: [...schoolIds] },
    },
    with: {
      contacts: {
        columns: { address: true },
        where: { channel: "email", stoppedAt: { isNull: true } },
      },
      logins: { columns: { id: true } },
      // All they have, since an invitation opens every role it names or none.
      roles: { columns: { id: true, role: true }, where: liveRole(now) },
    },
  });
}

export type SchoolLeader = {
  email: string | null;
  isIn: boolean;
  name: string;
  personId: string;
  schoolId: string;
  /** Until when their invitation opens. Null for whoever is in, or has none that still does. */
  until: Date | null;
};

/** For our team: who runs each school, and whether they got in. */
export async function readLeaders(schoolIds: readonly string[]): Promise<SchoolLeader[]> {
  if (schoolIds.length === 0) {
    return [];
  }

  return inSchools({ read: schoolIds }, async (db) => {
    const people = await listLeaders(db, schoolIds);

    const keys = await db.query.schoolKeys.findMany({
      columns: { endsAt: true, personId: true },
      where: {
        endsAt: { gt: new Date() },
        kind: "invitation",
        personId: { in: people.map(({ id }) => id) },
        stoppedAt: { isNull: true },
        usedAt: { isNull: true },
      },
    });

    return people.map((person) => ({
      email: person.contacts[0]?.address ?? null,
      isIn: person.logins.length > 0,
      name: getFullName(person),
      personId: person.id,
      schoolId: person.schoolId,
      until: keys.find(({ personId }) => personId === person.id)?.endsAt ?? null,
    }));
  });
}
