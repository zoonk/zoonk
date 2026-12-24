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

/**
 * Next bundles a server's code more than once: pages, routes and instrumentation each get a copy. A
 * transaction can pass between them (a sign-up's guest work, what Plus includes), and Prisma refuses a
 * parameter that another copy of its code made. Node loads these once for all. arktype is Prisma's own,
 * so `interpret-schemas.ts` has to configure the same one.
 */
export const DATABASE_PACKAGES = [
  "@prisma/orm-family-sql",
  "@prisma/orm-framework",
  "@prisma/orm-postgres",
  "@prisma/orm-target-postgres",
  "arktype",
];
