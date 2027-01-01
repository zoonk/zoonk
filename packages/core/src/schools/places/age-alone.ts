import { findPlace } from "./find-place";
import { isForGrownUps } from "./grown-ups";
import { type SchoolChanges } from "./place-schema";

/** From what age, or null where everyone is a grown-up and nobody's age is asked. */
export type AgeAlone = { from: number | null };

/**
 * From what age a teacher alone may let their students log in. Null where nobody read a law that clearly allows it for
 * somebody who isn't a grown-up. The law about children isn't a university's, so one has it in every country.
 */
export function findAgeAlone({
  changes,
  code,
}: {
  /** What this space made its own, which is where a university's is. */
  changes: SchoolChanges;
  code: string;
}): AgeAlone | null {
  return isForGrownUps(changes)
    ? { from: null }
    : (findPlace({ code }).privacy?.teacherAlone ?? null);
}
