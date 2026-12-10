import { execFileSync } from "node:child_process";
import { withCatalogLock } from "./lock.ts";

/**
 * Every web catalog's English is current before any package spreads into it, and under the lock
 * every other catalog write takes.
 */
await withCatalogLock(async () => {
  execFileSync("turbo", ["i18n:extract"], { stdio: "inherit" });
});
