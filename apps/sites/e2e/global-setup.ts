import { closeDatabase } from "@zoonk/db";
import { prepareE2EData } from "@zoonk/e2e/e2e-data";

/**
 * The database may be empty (a fresh CI shard) or reused after a cached build, so global setup
 * ensures the shared Library exists and clears shared test spend before workers start.
 */
export default async function globalSetup(): Promise<void> {
  await prepareE2EData();
  await closeDatabase();
}
