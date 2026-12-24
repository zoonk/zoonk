"use server";

import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { rememberSchool } from "./open-school";
import { getSamePlace } from "./same-place";

/** Opens another of this person's schools at the same place, with nothing of the first left on screen. */
export async function switchSchoolAction(schoolId: Unchecked<string>, pathname: Unchecked<string>) {
  const [mine, locale] = await Promise.all([getMySchools(), getAppLocale()]);
  const school = mine?.schools.find(({ id }) => id === schoolId);

  if (!school || typeof pathname !== "string") {
    return { status: "notFound" as const };
  }

  await rememberSchool(school.id);
  const areas = await getMyAreas({ schoolId: school.id });
  const href = getSamePlace({ areas, pathname });
  return redirect({ href, locale });
}
