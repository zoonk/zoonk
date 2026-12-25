import "server-only";
import { sql } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type May } from "../roles/role-rules";
import { readYearEnds } from "./judge-year";
import { readMarkBook } from "./read-mark-book";

type ClassYear = { classId: string; db: SchoolsDb; may: May };

/** How a class ends its year, held until the change is saved. It's for someone above its teachers. */
export async function holdClassYear({ classId, db, may }: ClassYear): Promise<void> {
  if (!may("see", "results")) {
    refuse("someoneAbove");
  }

  await db.execute(sql`SELECT id FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`);
}

/** The same, with how each student ends it. */
export async function holdYearEnds({
  classId,
  db,
  may,
  now,
  school,
}: ClassYear & { now: Date; school: SchoolFacts }) {
  await holdClassYear({ classId, db, may });
  return readYearEnds({ book: await readMarkBook({ classId, db, now, school }), db });
}
