import "server-only";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";

/** The school the menu shows, with what this person may open there. Null outside any school. */
export async function getCurrentSchool() {
  const mine = await getMySchools();
  const school = mine?.current;
  return school ? { areas: await getMyAreas({ schoolId: school.id }), school } : null;
}

export type CurrentSchool = NonNullable<Awaited<ReturnType<typeof getCurrentSchool>>>;
