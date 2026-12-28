import "server-only";
import { getChildren } from "@zoonk/core/schools/families/get-family";
import { type MySchool, getMySchools } from "@zoonk/core/schools/schools/my-schools";

/**
 * Where a child of theirs studies, by child, when it isn't the school the menu shows: somebody who teaches at one school
 * reads about their daughter in hers.
 */
export async function getChildSchools(): Promise<Record<string, MySchool>> {
  const mine = await getMySchools();

  if (!mine?.schools.some(({ id, isFamily }) => isFamily && id !== mine.current?.id)) {
    return {};
  }

  const children = await getChildren();
  const list = children.status === "ready" ? children.data : [];

  return Object.fromEntries(
    list.flatMap(({ id, schoolId }) => {
      const school = mine.schools.find((one) => one.id === schoolId);
      return school && schoolId !== mine.current?.id ? [[id, school] as const] : [];
    }),
  );
}
