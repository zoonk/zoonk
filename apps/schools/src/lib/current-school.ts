import "server-only";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { isUuid } from "@zoonk/utils/uuid";

/** The school the menu shows, with what this person may open there. Null outside any school. */
export async function getCurrentSchool() {
  const mine = await getMySchools();
  const school = mine?.current;
  return school ? { areas: await getMyAreas({ schoolId: school.id }), school } : null;
}

export type CurrentSchool = NonNullable<Awaited<ReturnType<typeof getCurrentSchool>>>;

/** The school the message that brought someone names, which may not be the one they had open last. */
export async function getNamedSchool(named: string | string[] | undefined) {
  const current = isUuid(named) ? null : await getCurrentSchool();
  const id = isUuid(named) ? named : current?.school.id;
  return id ? { areas: current?.areas ?? (await getMyAreas({ schoolId: id })), id } : null;
}
