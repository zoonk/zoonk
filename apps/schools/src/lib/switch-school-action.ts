"use server";

import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { rememberSchool } from "./open-school";
import { getSamePlace } from "./same-place";

/** Opens another of this person's schools, and says where in it: the same page when it's theirs there. */
export async function switchSchoolAction(schoolId: Unchecked<string>, pathname: Unchecked<string>) {
  const mine = await getMySchools();
  const school = mine?.schools.find(({ id }) => id === schoolId);

  if (!school || typeof pathname !== "string") {
    return { status: "notFound" as const };
  }

  await rememberSchool(school.id);
  const areas = await getMyAreas({ schoolId: school.id });
  return { href: getSamePlace({ areas, pathname }), status: "ready" as const };
}
