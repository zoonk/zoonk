import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName, getInitials } from "../day/shown-name";
import { liveRole } from "../roles/role-rules";

export type Helper = {
  initials: string;
  name: string;
  personId: string;
  /** Where to find them, such as a room. */
  place: string | null;
  /** What to call them on a button. */
  shortName: string;
};

/**
 * Who answers when a student asks for a person, in the school's order. Someone who left is skipped, so
 * nobody waits for them.
 */
export async function listHelpers({
  db,
  now,
  school: { settings },
}: {
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "settings">;
}): Promise<Helper[]> {
  const { helperPlaces, helpers } = settings;

  const named = await db.query.schoolPeople.findMany({
    where: { id: { in: [...helpers] }, roles: liveRole(now) },
  });

  const inOrder = helpers.flatMap((id) => named.find((person) => person.id === id) ?? []);

  return inOrder.map((person) => ({
    initials: getInitials(person),
    name: getFullName(person),
    personId: person.id,
    place: helperPlaces[person.id] || null,
    shortName: person.calledName ?? person.givenName,
  }));
}
