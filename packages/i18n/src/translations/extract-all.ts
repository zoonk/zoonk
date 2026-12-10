import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { withCatalogLock } from "./lock.ts";

const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

/**
 * Every web catalog's English is current before any package spreads into it, and under the lock
 * every other catalog write takes.
 */
await withCatalogLock(async () => {
  execFileSync("pnpm", ["exec", "turbo", "i18n:extract"], { cwd: REPO_ROOT, stdio: "inherit" });
});
