import { Client } from "pg";

/** An idle Neon compute or a busy local server can take this long to answer. */
const CONNECT_TIMEOUT_MS = 30_000;

/** The driver's own, since the app's drops the words that say which table was busy. */
export async function connectToMigrate(url: string): Promise<Client> {
  const client = new Client({ connectionString: url, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });
  await client.connect();
  return client;
}
