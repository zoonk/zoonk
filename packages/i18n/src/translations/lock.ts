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
    return readFileSync(LOCK, "utf8").trim();
  } catch {
    return "";
  }
}

/** Creating the file and writing its pid is one exclusive step, so two runs can't both own it. */
function claim() {
  try {
    writeFileSync(LOCK, String(process.pid), { flag: "wx" });
    return true;
  } catch {
    return false;
  }
}

function claimOrExplain() {
  if (claim()) {
    return;
  }

  const pid = Number(holder());

  // An empty file is a claim still being written, never a stale one.
  if (!Number.isInteger(pid) || pid <= 0 || isRunning(pid)) {
    throw new Error(
      "Another translation run is writing this checkout's catalogs. Run this again once it ends.",
    );
  }

  // Removing a stale lock can't be made one step with claiming it, so two runs could each remove the other's.
  throw new Error(
    `A translation run (process ${pid}) ended without releasing the catalog lock. Delete ${LOCK} and run this again.`,
  );
}

/**
 * Runs `work` while no other translation run in this checkout writes catalogs. Each run rewrites whole catalog files,
 * so two at once would lose each other's changes; the second one stops and says so instead of waiting. Commands
 * `work` starts inherit the lock through `ZOONK_I18N_LOCK_HELD`, so a nested run writes under its parent's.
 */
export async function withCatalogLock<Result>(work: () => Promise<Result>) {
  const inherited = process.env.ZOONK_I18N_LOCK_HELD;

  if (inherited && inherited === holder()) {
    return work();
  }

  mkdirSync(dirname(LOCK), { recursive: true });
  claimOrExplain();
  process.env.ZOONK_I18N_LOCK_HELD = String(process.pid);

  try {
    return await work();
  } finally {
    process.env.ZOONK_I18N_LOCK_HELD = "";
    rmSync(LOCK, { force: true });
  }
}
