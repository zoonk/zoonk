import { type SchoolsDb } from "../access/in-schools";
import { oweSchoolWork } from "../due/school-due";

/**
 * In the change that moves a class along its curriculum: a plan, a diary or a lesson given. The next look
 * finds the unit it's in and has the one after written. A class where nothing happens asks for nothing.
 */
export async function oweNextUnit(
  db: SchoolsDb,
  { classSubjectId, now }: { classSubjectId: string; now: Date },
): Promise<void> {
  await oweSchoolWork(db, { dueAt: now, kind: "writeCourse", rowId: classSubjectId });
}
