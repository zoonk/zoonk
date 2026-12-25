import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, keepYearNow, openOn, pickPlaceNow } from "../access/school-day";

type Asked = { now: Date; personId: string; school: { id: string; timeZone: string } };

/** A student's own class now, with its year, and the groups beside it. */
export async function readPlacesNow(db: SchoolsDb, { now, personId, school }: Asked) {
  const day = getSchoolDay({ now, timeZone: school.timeZone });

  const open = await db.query.enrollments.findMany({
    where: { AND: [openOn({ now, schools: [school] })], personId },
    with: { person: true, schoolClass: { with: { year: true } } },
  });

  const places = keepYearNow(open, day);

  return {
    groups: places.filter(({ kind }) => kind !== "main"),
    /** Null for one who's in none. */
    own: pickPlaceNow(
      places.filter(({ kind }) => kind === "main"),
      day,
    ),
  };
}

export async function readPlaceNow(db: SchoolsDb, asked: Asked) {
  const { own } = await readPlacesNow(db, asked);
  return own;
}
