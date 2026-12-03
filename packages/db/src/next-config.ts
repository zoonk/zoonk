import { databaseUrl } from "./checkout-database-url";

/**
 * For a Next app's `turbopack.resolveAlias`. The config runs in every local server and build but in
 * no deployed function, so it resolves this checkout's database once and the server bundle only
 * reads `DATABASE_URL`.
 *
 * @public
 */
export function databaseUrlAlias(): Record<string, string> {
  process.env.DATABASE_URL = databaseUrl();
  return { "#database-url": "@zoonk/db/server-database-url" };
}
