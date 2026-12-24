import { databaseUrl } from "./checkout-database-url";

/**
 * For a Next app's `turbopack.resolveAlias`. The config runs in every local server and build but in
 * no deployed function, so it resolves this checkout's database once and a production bundle only
 * reads `DATABASE_URL`. `next dev` reloads `.env` without rerunning the config, so its bundle keeps
 * the checkout lookup.
 *
 * @public
 */
export function databaseUrlAlias(): Record<string, string> {
  process.env.DATABASE_URL = databaseUrl();

  if (process.env.NODE_ENV === "development") {
    return {};
  }

  return { "#database-url": "@zoonk/db/server-database-url" };
}
