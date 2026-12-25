import "server-only";
import { type BuddyKind } from "@zoonk/db";
import { openSchools } from "../access/in-schools";
import { getSchoolReader } from "../access/reader";
import { toFullName } from "../keys/key-students";

/** Who a child or a family is here, for whoever has no account to say it. Null for an adult's account. */
export async function getMyName(): Promise<{
  /** The one they picked. Null for whoever hasn't, and for a family. */
  buddy: { kind: BuddyKind; name: string | null } | null;
  isStudent: boolean;
  name: string;
  personId: string;
  schoolId: string;
} | null> {
  "use cache: private";

  const reader = await getSchoolReader();
  const [place] = reader && reader.caller.kind !== "adult" ? reader.caller.places : [];

  if (!place) {
    return null;
  }

  const person = await openSchools({ read: [place.schoolId], writes: false }, ({ db }) =>
    db.query.schoolPeople
      .findFirst({
        columns: {
          buddyKind: true,
          buddyName: true,
          calledName: true,
          familyName: true,
          givenName: true,
        },
        where: { id: place.personId },
      })
      .then((row) => row ?? null),
  );

  return (
    person && {
      buddy: person.buddyKind && { kind: person.buddyKind, name: person.buddyName },
      isStudent: reader?.caller.kind === "student",
      name: toFullName(person),
      personId: place.personId,
      schoolId: place.schoolId,
    }
  );
}
