import "server-only";
import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { type SchoolsDb, inSchools } from "./in-schools";
import { type SchoolFacts, readSchoolFacts } from "./school-facts";

/**
 * For work a school owes, with no person behind it: a workflow's step or a sweep, which know the school from
 * `SchoolDue`. Null when the school is gone. No model is reached from inside. What a person asks for is a capability.
 */
export async function workInSchool<T>(
  schoolId: string,
  run: (input: { db: SchoolsDb; school: SchoolFacts }) => Promise<T>,
  { timeout }: { timeout?: number } = {},
): Promise<T | null> {
  const school = await readSchoolFacts(schoolId);

  return (
    school &&
    runWithAiClosed(() =>
      inSchools({ change: school, read: [], timeout }, (db) => run({ db, school })),
    )
  );
}
