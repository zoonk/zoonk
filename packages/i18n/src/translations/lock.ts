import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const LOCK = fileURLToPath(
  new URL("../../../../node_modules/.cache/zoonk-i18n.lock", import.meta.url),
);

function isRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function holder() {
  try {
    return Number(readFileSync(`${LOCK}/pid`, "utf8"));
  } catch {
    return Number.NaN;
  }
}

function claim() {
  try {
    mkdirSync(LOCK, { recursive: false });
    writeFileSync(`${LOCK}/pid`, String(process.pid));
    return true;
  } catch {
    return false;
  }
}

/**
 * Runs `work` while no other translation run in this checkout writes catalogs. Each run rewrites whole catalog files,
 * so two at once would lose each other's changes; the second one stops and says so instead of waiting.
 */
export async function withCatalogLock<Result>(work: () => Promise<Result>) {
  mkdirSync(dirname(LOCK), { recursive: true });

  if (!claim()) {
    const pid = holder();

    if (isRunning(pid)) {
      throw new Error(
        `Another translation run (process ${pid}) is writing this checkout's catalogs. Run this again once it ends.`,
      );
    }

    rmSync(LOCK, { force: true, recursive: true });

    if (!claim()) {
      throw new Error(
        "Another translation run took the catalog lock first. Run this again once it ends.",
      );
    }
  }

  try {
    return await work();
  } finally {
    rmSync(LOCK, { force: true, recursive: true });
  }
}
