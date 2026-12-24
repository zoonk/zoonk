import { Client } from "pg";
import { TEST_RUN_DATABASE_MARKER } from "./test-environment";

/** Only the fixture's trigger or constraint is installed by the owner. The app runs with its usual grants. */
export async function executeTestDdl(sql: string): Promise<void> {
  const url = new URL(process.env.TEST_OWNER_DATABASE_URL ?? "");
  const app = new URL(process.env.DATABASE_URL ?? "");

  if (
    url.host !== app.host ||
    url.pathname !== app.pathname ||
    !url.pathname.includes(TEST_RUN_DATABASE_MARKER)
  ) {
    throw new Error("Fixture DDL requires this suite's disposable database");
  }

  const client = new Client({ connectionString: url.href });
  await client.connect();

  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}
