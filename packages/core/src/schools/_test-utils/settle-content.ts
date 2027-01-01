import { db, matching, tables } from "@zoonk/db";

/**
 * Only a few things are written at once, whoever asks. So a test of whose turn it is runs apart from the others
 * (`vitest.config.mts`), and starts with nothing of theirs owed or being written.
 */
export async function settleContent(): Promise<void> {
  await db.delete(tables.schoolDues);

  await db
    .update(tables.contentWritings)
    .set({ endedAt: new Date(), state: "written" })
    .where(matching.contentWritings({ state: "writing" }));
}
