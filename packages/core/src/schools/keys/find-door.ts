import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { hasLeft, isOldEnoughToGetIn, letsStudentsIn } from "../access/lets-in";
import { type SchoolFacts } from "../access/school-facts";

/**
 * Whether a class's students get in now. `schoolLeft` is all a student hears, whatever closed it: the plan's end, our
 * team, a colleague who left or a class that's too young for a teacher alone. `closed` is a school's own that never
 * opened.
 */
export async function findDoor({
  classId,
  db,
  now,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<"closed" | "open" | "schoolLeft"> {
  if (hasLeft(school)) {
    return "schoolLeft";
  }

  const isClosed = school.kind === "solo" ? "schoolLeft" : "closed";

  if (!(await letsStudentsIn({ db, now, school }))) {
    return isClosed;
  }

  const schoolClass = await db.query.schoolClasses.findFirst({
    columns: { gradeKeys: true },
    where: { id: classId },
  });

  return isOldEnoughToGetIn({ gradeKeys: schoolClass?.gradeKeys ?? [], school })
    ? "open"
    : isClosed;
}
