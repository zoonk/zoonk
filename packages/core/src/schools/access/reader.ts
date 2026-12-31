import "server-only";
import { cacheTag } from "next/cache";
import { type Grant, listGrants } from "./grants";
import { openSchools } from "./in-schools";
import { hasLeft, isClosedToStudent } from "./lets-in";
import { type SchoolFacts, readSchoolsAndTheirs } from "./school-facts";
import { getSchoolTag } from "./school-tags";
import { type SchoolCaller, getSchoolCaller } from "./who";

export type SchoolReader = {
  caller: SchoolCaller;
  /** One render only. Actions and API calls read grants in their own transaction. */
  pageGrants?: readonly Grant[];
  schools: SchoolFacts[];
};

/** What somebody sent, and what it's for. */
export type Asking<Capability> = { capability: Capability; reader: SchoolReader; sent: unknown };

async function readCaller(): Promise<SchoolReader | null> {
  const caller = await getSchoolCaller();

  return (
    caller && {
      caller,
      schools: await readSchoolsAndTheirs(caller.places.map(({ schoolId }) => schoolId)),
    }
  );
}

function isOfSchoolThatLeft({ caller, schools }: SchoolReader): boolean {
  return caller.kind === "student" && schools.some((school) => hasLeft(school));
}

/**
 * Who is asking and the schools they can reach, read now. What a change starts from. A student whose school
 * left is nobody here anymore, whatever their session says.
 */
export async function readSchoolReader(): Promise<SchoolReader | null> {
  const reader = await readCaller();
  return reader && !isOfSchoolThatLeft(reader) ? reader : null;
}

/** Whether that's why nobody is here, so the screen can say it. */
export async function isStudentsSchoolGone(): Promise<boolean> {
  "use cache: private";

  const reader = await readCaller();

  if (reader?.caller.kind !== "student") {
    return false;
  }

  const { caller, schools } = reader;
  const read = schools.map(({ id }) => id);

  return openSchools({ read, writes: false }, async ({ db }) => {
    for (const { personId, schoolId } of caller.places) {
      const school = schools.find(({ id }) => id === schoolId);

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      if (school && (await isClosedToStudent({ db, now: new Date(), personId, school }))) {
        return true;
      }
    }

    return false;
  });
}

/** The same, once for all the reads of a page. */
export async function getSchoolReader() {
  "use cache: private";

  const reader = await readSchoolReader();

  if (!reader) {
    return null;
  }

  const { caller, schools } = reader;

  schools.forEach(({ id }) => {
    cacheTag(
      getSchoolTag({ area: "roles", schoolId: id }),
      getSchoolTag({ area: "settings", schoolId: id }),
    );
  });

  const read = schools.map(({ id }) => id);

  const pageGrants = await openSchools({ read, writes: false }, ({ db }) =>
    listGrants({ caller, db, now: new Date(), schools }),
  );

  return { caller, pageGrants, schools };
}
