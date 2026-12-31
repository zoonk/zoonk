import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type ReadsOf } from "./in-schools";

type LibraryDb = ReadsOf<
  | "curriculumFrameworks"
  | "curriculumItemLessons"
  | "curriculumItemSkills"
  | "curriculumItems"
  | "readingTexts"
  | "teachingPlans"
  | "writingTasks"
>;

/** What's everyone's: official curricula, their links and Zoonk's plans, and no school's own. */
export function readSharedLibrary<T>(run: (client: LibraryDb) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION READ ONLY`);

    await tx.execute(sql`
      SELECT set_config('app.school_ids', '{}', true), set_config('app.school_id', '', true),
        set_config('role', 'zoonk_schools', true)`);

    return run(tx);
  });
}

/** For our loaders and writers only: what a school makes is its own, and goes through a capability. */
export function changeSharedLibrary<T>(run: (client: LibraryDb) => Promise<T>): Promise<T> {
  return db.transaction((tx) => inSharedLibrary(tx, run));
}

/**
 * The same inside a transaction that also changes what isn't the library's, such as an approved content fix.
 * What comes after it is on the ordinary connection again.
 */
export async function inSharedLibrary<T>(
  tx: TransactionClient,
  run: (client: LibraryDb) => Promise<T>,
): Promise<T> {
  await tx.execute(sql`
    SELECT set_config('app.school_ids', '{}', true), set_config('app.school_id', ${SHARED_LIBRARY}, true),
      set_config('app.keeps_records', 'off', true), set_config('app.admits_students', 'off', true),
      set_config('role', 'zoonk_schools', true)`);

  const result = await run(tx);

  await tx.execute(
    sql`SELECT set_config('role', 'none', true), set_config('app.school_id', '', true)`,
  );

  return result;
}
