import "server-only";
import { type BuddyKind } from "@zoonk/db";
import { openSchools } from "../access/in-schools";
import { getSchoolReader } from "../access/reader";
import { getFullName } from "../day/shown-name";
import { readPlaceNow } from "../people/place-now";
import { yearRulesSchema } from "../places/year-schema";

/** Who a child or a family is here, for whoever has no account to say it. Null for an adult's account. */
export async function getMyName(): Promise<{
  /** A student's, by the grade they're in, which says how a page speaks to them. Null for one in no class, and for a family. */
  age: number | null;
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

  const isStudent = reader?.caller.kind === "student";
  const school = reader?.schools.find(({ id }) => id === place.schoolId);

  const found = await openSchools({ read: [place.schoolId], writes: false }, async ({ db }) => {
    const person = await db.query.schoolPeople.findFirst({
      columns: {
        buddyKind: true,
        buddyName: true,
        calledName: true,
        familyName: true,
        givenName: true,
      },
      where: { id: place.personId },
    });

    const own =
      isStudent && school
        ? await readPlaceNow(db, { now: new Date(), personId: place.personId, school })
        : null;

    return { own, person };
  });

  const { own, person } = found;

  const grades = own
    ? yearRulesSchema.parse(own.schoolClass.year.rules).stages.flatMap((stage) => stage.grades)
    : [];

  return person
    ? {
        age: grades.find(({ key }) => key === own?.gradeKey)?.age ?? null,
        buddy: person.buddyKind && { kind: person.buddyKind, name: person.buddyName },
        isStudent,
        name: getFullName(person),
        personId: place.personId,
        schoolId: place.schoolId,
      }
    : null;
}
