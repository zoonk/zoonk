import "server-only";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { inClassOn } from "../attendance/expected-students";
import { findTakers } from "../tests/who-takes";
import { listAway } from "./list-away";

/** Whose answers a room may keep: the class that day, or of it the ones its test is for. */
export async function listWhoAnswers({
  classId,
  day: isoDay,
  db,
  testId,
}: {
  classId: string;
  day: string;
  db: SchoolsDb;
  testId: string | null | undefined;
}) {
  const day = parseIsoDay(isoDay);
  const test = testId ? await db.query.assignments.findFirst({ where: { id: testId } }) : null;
  const takers = test ? await findTakers(db, test) : null;

  const inClass = await db.query.enrollments.findMany({
    columns: { id: true, personId: true },
    where: inClassOn({ classId, day }),
  });

  const students = inClass.filter(({ id }) => !takers || takers.has(id));
  const away = await listAway({ classId, day, db });

  return {
    known: new Set(students.map(({ id }) => id)),
    /** Without whoever the attendance says is away. */
    present: new Set(students.flatMap(({ id }) => (away.has(id) ? [] : [id]))),
    students,
  };
}
