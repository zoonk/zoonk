import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";

/** Reads or writes a school's rows with no person behind it. */
export async function withinSchool<T>(
  schoolId: string,
  run: (db: SchoolsDb) => Promise<T>,
): Promise<T> {
  const result = await workInSchool(schoolId, async ({ db }) => ({ value: await run(db) }));

  if (!result) {
    throw new Error("The school is gone");
  }

  return result.value;
}
