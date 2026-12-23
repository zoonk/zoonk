import "server-only";
import { cacheTag } from "next/cache";
import { type SchoolFacts, readSchoolsAndTheirs } from "./school-facts";
import { getSchoolTag } from "./school-tags";
import { type SchoolCaller, getSchoolCaller } from "./who";

export type SchoolReader = { caller: SchoolCaller; schools: SchoolFacts[] };

/** Who is asking and the schools they can reach, read now. What a change starts from. */
export async function readSchoolReader(): Promise<SchoolReader | null> {
  const caller = await getSchoolCaller();

  return (
    caller && {
      caller,
      schools: await readSchoolsAndTheirs(caller.places.map(({ schoolId }) => schoolId)),
    }
  );
}

/** The same, once for all the reads of a page. */
export async function getSchoolReader(): Promise<SchoolReader | null> {
  "use cache: private";

  const reader = await readSchoolReader();

  reader?.schools.forEach(({ id }) => {
    cacheTag(
      getSchoolTag({ area: "roles", schoolId: id }),
      getSchoolTag({ area: "settings", schoolId: id }),
    );
  });

  return reader;
}
