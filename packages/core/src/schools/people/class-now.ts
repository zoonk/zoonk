import { type Enrollment } from "@zoonk/db";
import { getSchoolDay, openOn, pickPlaceNow } from "../access/school-day";

type Asked = { now: Date; school: { id: string; timeZone: string } };

/** What to read with a child so `getClassNameNow` can say which class they're in. */
export function withClassesNow({ now, school }: Asked) {
  return {
    enrollments: {
      where: { AND: [openOn({ now, schools: [school] })], kind: "main" as const },
      with: { schoolClass: { columns: { name: true } } } as const,
    },
  };
}

/** The class a child is in today. Null for one who's in none. */
export function getClassNameNow(
  {
    enrollments,
  }: {
    enrollments: readonly (Pick<Enrollment, "endsOn" | "startsOn"> & {
      schoolClass: { name: string };
    })[];
  },
  { now, school }: Asked,
): string | null {
  const day = getSchoolDay({ now, timeZone: school.timeZone });
  return pickPlaceNow(enrollments, day)?.schoolClass.name ?? null;
}
