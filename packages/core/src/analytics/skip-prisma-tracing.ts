import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const PRISMA_CLIENT_FILE = "/@prisma/orm-family-sql/dist/orm-client.mjs";

/**
 * Sentry parses and rewrites Prisma's whole client as it loads, to trace queries we already trace
 * through `pg`, and leaving its Prisma integration out doesn't stop it. That took a third of a new
 * server's first page. The hook registered last runs first, so call this after Sentry's `init`: it
 * loads the file as it is, and every other file goes on to Sentry.
 */
export function skipPrismaTracing(): void {
  registerHooks({
    load(url, context, nextLoad) {
      return url.endsWith(PRISMA_CLIENT_FILE)
        ? { format: "module", shortCircuit: true, source: readFileSync(new URL(url)) }
        : nextLoad(url, context);
    },
  });
}
