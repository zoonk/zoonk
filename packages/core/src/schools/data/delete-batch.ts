import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { type Held, lockRecords, readHeld } from "./hold-records";

/** Long enough for a batch's files, which go before the rows that name them. */
const TIMEOUT_MS = 60_000;

export type Deleting = {
  /** Kept too, such as the family of a held student when all the rest of a school goes. */
  alsoHeld?: readonly string[];
  /** Holds were asked about when this deletion began, and none is taken since. */
  isBegun?: boolean;
  now: Date;
  schoolId: string;
};

const NOTHING_HELD: Held = { everyone: false, ids: [] };

/** Everyone whose records this may not touch, or null when that's everyone. */
export async function findHeldIds(
  db: Pick<SchoolsDb, "$queryRaw">,
  { alsoHeld = [], isBegun, now, schoolId }: Deleting,
): Promise<string[] | null> {
  await lockRecords(db, schoolId);
  const { everyone, ids } = isBegun ? NOTHING_HELD : await readHeld(db, { now, schoolId });
  return everyone ? null : [...ids, ...alsoHeld];
}

/**
 * One batch of what's too old. The holds are read under the lock a hold takes, so one is either seen here or
 * waits for this batch and keeps all the rest. Null when everything is held.
 */
export function deleteBatch<T>(
  deleting: Deleting,
  run: (input: { db: SchoolsDb; heldIds: string[] }) => Promise<T>,
): Promise<T | null> {
  return workInSchool(
    deleting.schoolId,
    async ({ db }) => {
      const heldIds = await findHeldIds(db, deleting);
      return heldIds && run({ db, heldIds });
    },
    { timeout: TIMEOUT_MS },
  );
}
