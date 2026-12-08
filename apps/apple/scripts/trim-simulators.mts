// Imported by scripts/worktree/sweep.mts, so nothing here may come from node_modules.

import { spawnSync } from "node:child_process";
import { closeSync, ftruncateSync, lstatSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { deviceClaims } from "./device-claims.mts";
import { getBootedSimulators, isAbandonedTest, tryLocking, underChoosingLock } from "./leases.mts";
import { type Simulator, TEMPORARY_TEST_SIMULATOR_NAME, listSimulators } from "./simulators.mts";
import { isSlimmingEnabled, slimSimulator } from "./slim-simulator.mts";

// iOS's wallpaper service adds snapshots to this store on every boot and never removes them, until
// it outgrows everything else on the simulator. It rebuilds the wallpaper on the next boot.
const POSTER_STORE = path.join(
  "data",
  "Library",
  "Application Support",
  "PRBPosterExtensionDataStore",
);

const POSTER_STORE_LIMIT_BYTES = 1024 ** 3;
const MAX_REUSABLE_TEST_SIMULATORS = 3;

function sizeOf(target: string): number {
  const stats = lstatSync(target, { throwIfNoEntry: false });

  if (!stats?.isDirectory()) {
    return stats?.size ?? 0;
  }

  return readdirSync(target).reduce((total, name) => total + sizeOf(path.join(target, name)), 0);
}

function isBooted(udid: string): boolean {
  return getBootedSimulators().some((device) => device.udid === udid);
}

function readClaimsOrSkip(report: (line: string) => void): Map<string, string> | undefined {
  try {
    return deviceClaims();
  } catch (error) {
    report(
      `Skipped simulator reclamation: could not read agent-device claims (${error instanceof Error ? error.message : String(error)}).`,
    );

    return undefined;
  }
}

function hasAbandonedTestMark(udid: string): boolean {
  try {
    return isAbandonedTest(udid);
  } catch {
    return false;
  }
}

function shutDownOrphanedTestDevice({
  device,
  dryRun,
  lock,
  report,
}: {
  device: Simulator;
  dryRun: boolean;
  lock: number;
  report: (line: string) => void;
}): void {
  if (dryRun) {
    report(`Would shut down orphaned test simulator ${device.name} (${device.udid}).`);
    return;
  }

  const result = spawnSync("xcrun", ["simctl", "shutdown", device.udid], { encoding: "utf8" });

  if (result.status !== 0) {
    report(
      `Failed to shut down orphaned test simulator ${device.name} (${device.udid}): ${result.stderr.trim() || `exit ${result.status ?? 1}`}.`,
    );

    return;
  }

  // Clear the abandoned test lease mark so a later manual boot of this device is not reaped.
  ftruncateSync(lock);
  report(`Shut down orphaned test simulator ${device.name} (${device.udid}).`);
}

function deleteExcessTestDevice({
  device,
  dryRun,
  report,
}: {
  device: Simulator;
  dryRun: boolean;
  report: (line: string) => void;
}): void {
  if (dryRun) {
    report(`Would delete excess test simulator ${device.name} (${device.udid}).`);
    return;
  }

  const result = spawnSync("xcrun", ["simctl", "delete", device.udid], { encoding: "utf8" });

  if (result.status !== 0) {
    report(
      `Failed to delete excess test simulator ${device.name} (${device.udid}): ${result.stderr.trim() || `exit ${result.status ?? 1}`}.`,
    );

    return;
  }

  report(`Deleted excess test simulator ${device.name} (${device.udid}).`);
}

function inspectOwnedDevice({
  device,
  dryRun,
  keptShutdown,
  lock,
  report,
}: {
  device: Simulator;
  dryRun: boolean;
  keptShutdown: { count: number };
  lock: number;
  report: (line: string) => void;
}): void {
  const isOwnedTestDevice = device.name === TEMPORARY_TEST_SIMULATOR_NAME;
  const abandoned = isOwnedTestDevice || hasAbandonedTestMark(device.udid);

  if (device.state !== "Shutdown") {
    if (abandoned) {
      shutDownOrphanedTestDevice({ device, dryRun, lock, report });
    } else {
      report(
        `Note: named simulator ${device.name} (${device.udid}) is booted without a lease or agent-device claim.`,
      );
    }

    return;
  }

  if (isOwnedTestDevice) {
    keptShutdown.count += 1;

    if (keptShutdown.count > MAX_REUSABLE_TEST_SIMULATORS) {
      deleteExcessTestDevice({ device, dryRun, report });
    }
  }
}

/**
 * Shuts down unlocked, unclaimed Zoonk test simulators left booted by crashed runs, deletes excess
 * shut-down test simulators beyond the reusable pool, and logs (never kills) unleased named
 * simulators left booted so interactive walks stay safe.
 */
export function reclaimOrphanedTestSimulators({
  dryRun = false,
  report,
}: {
  dryRun?: boolean;
  report: (line: string) => void;
}): void {
  if (!readClaimsOrSkip(report)) {
    return;
  }

  underChoosingLock(() => {
    const claims = readClaimsOrSkip(report);

    if (!claims) {
      return;
    }

    const iosDevices = Object.entries(listSimulators().devices)
      .filter(([runtime]) => runtime.includes(".SimRuntime.iOS-"))
      .flatMap(([, devices]) =>
        devices.filter((device) => device.isAvailable && !claims.has(device.udid)),
      );

    const keptShutdown = { count: 0 };

    for (const device of iosDevices) {
      const lock = tryLocking(device);

      if (lock !== undefined) {
        try {
          inspectOwnedDevice({ device, dryRun, keptShutdown, lock, report });
        } finally {
          closeSync(lock);
        }
      }
    }
  });
}

function trimShutdownDevice({
  device,
  oversized,
  remove,
  slim,
  storePath,
}: {
  device: Simulator & { isIos: boolean };
  oversized: boolean;
  remove: (target: string) => void;
  slim: boolean;
  storePath: string;
}): void {
  const lock = tryLocking(device);

  if (lock === undefined) {
    return;
  }

  // Someone may have booted it by hand since the list was read; a hand boot takes no lock.
  try {
    if (!isBooted(device.udid)) {
      if (oversized) {
        remove(storePath);
      }

      if (slim && device.isIos) {
        slimSimulator({ udid: device.udid });
      }
    }
  } finally {
    closeSync(lock);
  }
}

/**
 * Removes oversized wallpaper stores and pre-applies the slim daemon profile on shut-down
 * simulators nobody holds, keeping their apps and data intact.
 */
export function trimSimulators(
  remove: (target: string) => void,
  { dryRun = false }: { dryRun?: boolean } = {},
): void {
  let claims: Map<string, string> | undefined;

  try {
    claims = deviceClaims();
  } catch {
    claims = undefined;
  }

  const devices = Object.entries(listSimulators().devices).flatMap(([runtime, entries]) =>
    entries
      .filter((entry) => entry.state === "Shutdown")
      .map((device) => ({ ...device, isIos: runtime.includes(".SimRuntime.iOS-") })),
  );

  const simulatorsDirectory = path.join(homedir(), "Library", "Developer", "CoreSimulator");
  const storeOf = (udid: string) => path.join(simulatorsDirectory, "Devices", udid, POSTER_STORE);
  const slim = !dryRun && isSlimmingEnabled() && claims !== undefined;

  for (const device of devices) {
    const storePath = storeOf(device.udid);
    const oversized = sizeOf(storePath) > POSTER_STORE_LIMIT_BYTES;
    const canSlim = slim && device.isIos && !claims?.has(device.udid);

    if (oversized || canSlim) {
      trimShutdownDevice({ device, oversized, remove, slim: canSlim, storePath });
    }
  }
}
