// Imported by scripts/worktree/sweep.mts, so nothing here may come from node_modules.

import { spawnSync } from "node:child_process";
import { closeSync, ftruncateSync, lstatSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { parseElapsedMs } from "../../../scripts/dev/process-time.mts";
import { type DeviceClaimDetail, deviceClaimDetails } from "./device-claims.mts";
import { getBootedSimulators, isAbandonedTest, tryLocking, underChoosingLock } from "./leases.mts";
import {
  OLDEST_RUNTIME,
  type Simulator,
  TEMPORARY_TEST_SIMULATOR_NAME,
  listSimulators,
} from "./simulators.mts";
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

/** Idle simulators hold gigabytes of memory each and reboot quickly when needed again. */
export const IDLE_SIMULATOR_MS = 30 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
// Every process's full command line passes Node's 1 MB default on a busy machine.
const PS_OUTPUT_BYTES = 100 * 1024 ** 2;

type RunningProcess = { command: string; elapsedMs: number };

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

function readClaimsOrSkip(
  report: (line: string) => void,
): Map<string, DeviceClaimDetail> | undefined {
  try {
    return deviceClaimDetails();
  } catch (error) {
    report(
      `Skipped simulator reclamation: could not read agent-device claims (${error instanceof Error ? error.message : String(error)}).`,
    );

    return undefined;
  }
}

/** `subject` names the device in the sweep's log, such as "simulator iPhone 17 (<udid>)". */
function shutDownSimulator({
  device,
  dryRun,
  lock,
  report,
  subject,
}: {
  device: Simulator;
  dryRun: boolean;
  lock: number;
  report: (line: string) => void;
  subject: string;
}): void {
  if (dryRun) {
    report(`Would shut down ${subject}.`);
    return;
  }

  const result = spawnSync("xcrun", ["simctl", "shutdown", device.udid], { encoding: "utf8" });

  if (result.status !== 0) {
    report(
      `Failed to shut down ${subject}: ${result.stderr.trim() || `exit ${result.status ?? 1}`}.`,
    );

    return;
  }

  // Clear the abandoned test lease mark so a later manual boot of this device is not reaped.
  ftruncateSync(lock);
  report(`Shut down ${subject}.`);
}

/**
 * Nothing when `ps` fails: a list cut short could hold a simulator's boot but not the app someone
 * is using on it, and make it look idle.
 */
function listRunningProcesses(): RunningProcess[] {
  const result = spawnSync("ps", ["-axo", "etime=,command="], {
    encoding: "utf8",
    maxBuffer: PS_OUTPUT_BYTES,
  });

  if (result.status !== 0 || result.error) {
    return [];
  }

  return result.stdout.split("\n").flatMap((line) => {
    const [elapsed = "", ...command] = line.trim().split(/\s+/u);
    const elapsedMs = parseElapsedMs(elapsed);

    return elapsedMs === undefined ? [] : [{ command: command.join(" "), elapsedMs }];
  });
}

/**
 * How long ago the simulator booted or last launched an app (none while it's on screen), or nothing
 * when its processes aren't in the list. A walk holds a lease or an agent-device claim, so a
 * simulator nobody holds that launched nothing for hours belongs to a task that ended.
 */
export function getSimulatorIdleMs({
  processes,
  udid,
}: {
  processes: RunningProcess[];
  udid: string;
}): number | undefined {
  const data = `/Devices/${udid}/data/`;

  const boot = processes.find(
    ({ command }) => command.includes("launchd_sim") && command.includes(data),
  );

  if (!boot) {
    return undefined;
  }

  const apps = processes
    .filter(({ command }) => command.includes(`${data}Containers/Bundle/Application/`))
    .map(({ elapsedMs }) => elapsedMs);

  return isOnScreen({ processes, udid }) ? 0 : Math.min(boot.elapsedMs, ...apps);
}

/**
 * A person may be tapping the simulator DeviceHub shows, or any the older Simulator app shows,
 * without launching an app, so those count as in use.
 */
function isOnScreen({ processes, udid }: { processes: RunningProcess[]; udid: string }): boolean {
  return processes.some(
    ({ command }) =>
      command.includes("/Simulator.app/Contents/MacOS/Simulator") ||
      (command.includes("/DeviceHub.app/") && command.includes(`-CurrentDeviceUDID ${udid}`)),
  );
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

  report(
    result.status === 0
      ? `Deleted excess test simulator ${device.name} (${device.udid}).`
      : `Failed to delete excess test simulator ${device.name} (${device.udid}): ${result.stderr.trim() || `exit ${result.status ?? 1}`}.`,
  );
}

function formatIdle(idleMs: number): string {
  return idleMs >= HOUR_MS
    ? `${(idleMs / HOUR_MS).toFixed(1)} h`
    : `${Math.round(idleMs / MINUTE_MS)} min`;
}

function inspectOwnedDevice({
  claim,
  device,
  dryRun,
  keptShutdown,
  lock,
  processes,
  report,
}: {
  claim?: DeviceClaimDetail;
  device: Simulator;
  dryRun: boolean;
  keptShutdown: { count: number };
  lock: number;
  processes: RunningProcess[];
  report: (line: string) => void;
}): void {
  if (device.state === "Shutdown") {
    if (!claim && device.name === TEMPORARY_TEST_SIMULATOR_NAME) {
      keptShutdown.count += 1;

      if (keptShutdown.count > MAX_REUSABLE_TEST_SIMULATORS) {
        deleteExcessTestDevice({ device, dryRun, report });
      }
    }

    return;
  }

  if (!claim && (device.name === TEMPORARY_TEST_SIMULATOR_NAME || isAbandonedTest(device.udid))) {
    const subject = `orphaned test simulator ${device.name} (${device.udid})`;
    shutDownSimulator({ device, dryRun, lock, report, subject });
    return;
  }

  const idle = getSimulatorIdleMs({ processes, udid: device.udid });

  if (idle !== undefined && idle >= IDLE_SIMULATOR_MS) {
    const qualifier = claim?.workspaceGone ? " (claimed by a deleted workspace)" : "";
    const subject = `simulator ${device.name} (${device.udid})${qualifier}, unused for ${formatIdle(idle)}`;
    shutDownSimulator({ device, dryRun, lock, report, subject });
    return;
  }

  if (!claim) {
    report(
      `Note: named simulator ${device.name} (${device.udid}) is booted without a lease or agent-device claim.`,
    );
  }
}

/**
 * Shuts down simulators nobody actively leases or claims that are Zoonk test devices left by
 * crashed runs, or that launched no app for `IDLE_SIMULATOR_MS` (including simulators whose
 * agent-device claim points at a deleted workspace, without closing that session): an idle
 * simulator holds memory that builds then page out. Deletes excess shut-down test simulators beyond
 * the reusable pool.
 */
export function reclaimOrphanedTestSimulators({
  dryRun = false,
  report,
}: {
  dryRun?: boolean;
  report: (line: string) => void;
}): void {
  underChoosingLock(() => {
    const claims = readClaimsOrSkip(report);

    if (!claims) {
      return;
    }

    const iosDevices = Object.entries(listSimulators().devices)
      .filter(([runtime]) => runtime.includes(".SimRuntime.iOS-"))
      // Tests lease only the oldest iOS's, so those are the ones worth keeping.
      .toSorted(
        ([left], [right]) => Number(right === OLDEST_RUNTIME) - Number(left === OLDEST_RUNTIME),
      )
      .flatMap(([, devices]) =>
        devices.filter((device) => {
          const claim = claims.get(device.udid);
          return device.isAvailable && (!claim || claim.workspaceGone);
        }),
      );

    const keptShutdown = { count: 0 };
    const processes = listRunningProcesses();

    for (const device of iosDevices) {
      const lock = tryLocking(device);

      if (lock !== undefined) {
        try {
          inspectOwnedDevice({
            claim: claims.get(device.udid),
            device,
            dryRun,
            keptShutdown,
            lock,
            processes,
            report,
          });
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
  let claims: Map<string, DeviceClaimDetail> | undefined;

  try {
    claims = deviceClaimDetails();
  } catch {
    return;
  }

  const devices = Object.entries(listSimulators().devices).flatMap(([runtime, entries]) =>
    entries
      .filter((entry) => entry.state === "Shutdown")
      .map((device) => ({ ...device, isIos: runtime.includes(".SimRuntime.iOS-") })),
  );

  const simulatorsDirectory = path.join(homedir(), "Library", "Developer", "CoreSimulator");
  const storeOf = (udid: string) => path.join(simulatorsDirectory, "Devices", udid, POSTER_STORE);
  const slim = !dryRun && isSlimmingEnabled();

  for (const device of devices) {
    if (!claims.has(device.udid)) {
      const storePath = storeOf(device.udid);
      const oversized = sizeOf(storePath) > POSTER_STORE_LIMIT_BYTES;
      const canSlim = slim && device.isIos;

      if (oversized || canSlim) {
        trimShutdownDevice({ device, oversized, remove, slim: canSlim, storePath });
      }
    }
  }
}
