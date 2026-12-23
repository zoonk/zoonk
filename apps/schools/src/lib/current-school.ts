import "server-only";
import { type SchoolAreas, getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";

/** Who has Settings: whoever changes how the school works, or handles its money. */
export function hasSettings(areas: SchoolAreas | undefined): boolean {
  return areas?.settings === "change" || areas?.money !== undefined;
}

/** The school the menu shows, with what this person may open there. Null outside any school. */
export async function getCurrentSchool() {
  const mine = await getMySchools();
  const school = mine?.current;
  return school ? { areas: await getMyAreas({ schoolId: school.id }), school } : null;
}
