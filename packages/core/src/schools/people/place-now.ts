import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOn, pickPlaceNow } from "../access/school-day";

/** A student's own class now, with its year. Null for one who's in none. */
export async function readPlaceNow(
  db: SchoolsDb,
  {
    now,
    personId,
    school,
  }: { now: Date; personId: string; school: { id: string; timeZone: string } },
) {
  const places = await db.query.enrollments.findMany({
    where: { AND: [openOn({ now, schools: [school] })], kind: "main", personId },
    with: { person: true, schoolClass: { with: { year: true } } },
  });

  return pickPlaceNow(places, getSchoolDay({ now, timeZone: school.timeZone }));
}
