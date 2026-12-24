import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { listWholePerson } from "../people/person-ids";
import { readHeld } from "./hold-records";

type Asked = { now: Date; personId: string; school: SchoolFacts };

/**
 * Whether a student's records may be forgotten now, asked by the page, by the request and by the deletion
 * itself. Someone whose last day hasn't passed, or who has a place in a year to come, still studies here.
 */
export async function whyNotForget(
  db: SchoolsDb,
  { now, personId, school }: Asked,
): Promise<"held" | "notStudent" | "stillHere" | null> {
  const ids = await listWholePerson(db, personId);
  const theirs = { personId: { in: ids } };
  const today = getSchoolDay({ now, timeZone: school.timeZone });

  // An adult never studied here, and their records aren't a child's to forget.
  if ((await db.enrollment.count({ where: theirs })) === 0) {
    return "notStudent";
  }

  const open = await db.enrollment.count({
    where: {
      ...theirs,
      OR: [openOn({ now, schools: [school] }), { endsOn: null }, { endsOn: { gte: today } }],
    },
  });

  if (open > 0) {
    return "stillHere";
  }

  const held = await readHeld(db, { now, schoolId: school.id });
  return held.everyone || ids.some((id) => held.ids.includes(id)) ? "held" : null;
}
