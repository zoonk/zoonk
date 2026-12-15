import { closeSync } from "node:fs";
import { availableParallelism, homedir, loadavg } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { openExclusiveLock, tryExclusiveLock } from "../../../scripts/dev/exclusive-lock.mts";
import { type AndroidToolchain } from "./android-toolchain.mts";
import { countConnectedEmulators } from "./emulator-process.mts";

const BUSY_MAX_EMULATORS = 2;
const QUIET_MAX_EMULATORS = 4;
const POLL_INTERVAL_MS = 2000;
const REPORT_INTERVAL_MS = 30_000;
const MAX_WAIT_MS = 600_000;
const DEFAULT_LOCK_DIRECTORY = path.join(homedir(), ".cache", "zoonk", "emulators");

export type EmulatorLock = { release: () => void };

const NOOP_LOCK: EmulatorLock = { release: () => false };

export function getMaxRunningEmulators({
  cpus = availableParallelism(),
  loadAverage = loadavg()[0] ?? Number.POSITIVE_INFINITY,
}: { cpus?: number; loadAverage?: number } = {}): number {
  return loadAverage < cpus ? QUIET_MAX_EMULATORS : BUSY_MAX_EMULATORS;
}

export function underChoosingLock<T>(action: () => T, lockDirectory = DEFAULT_LOCK_DIRECTORY): T {
  if (process.platform !== "darwin") {
    return action();
  }

  const descriptor = openExclusiveLock({ lockPath: path.join(lockDirectory, "choosing") });

  try {
    return action();
  } finally {
    closeSync(descriptor);
  }
}

export function tryLockEmulatorSerial(
  serial: string,
  lockDirectory = DEFAULT_LOCK_DIRECTORY,
): EmulatorLock | undefined {
  if (process.platform !== "darwin") {
    return NOOP_LOCK;
  }

  const descriptor = tryExclusiveLock(path.join(lockDirectory, `serial-${serial}`));

  if (descriptor === undefined) {
    return undefined;
  }

  let released = false;

  return {
    release: () => {
      if (!released) {
        released = true;
        closeSync(descriptor);
      }
    },
  };
}

function tryClaimBootSlotOnce({
  countRunning,
  limit,
  lockDirectory,
}: {
  countRunning: () => number;
  limit: number;
  lockDirectory: string;
}):
  | { lock: EmulatorLock; pending: number; running: number }
  | { lock: undefined; pending: number; running: number } {
  return underChoosingLock(() => {
    const running = countRunning();

    if (process.platform !== "darwin") {
      return running < limit
        ? { lock: NOOP_LOCK, pending: 0, running }
        : { lock: undefined, pending: 0, running };
    }

    let pending = 0;
    let claimedDescriptor: number | undefined;

    for (let slot = 0; slot < QUIET_MAX_EMULATORS; slot += 1) {
      const descriptor = tryExclusiveLock(path.join(lockDirectory, `boot-${slot}`));

      if (descriptor === undefined) {
        pending += 1;
      } else if (claimedDescriptor === undefined) {
        claimedDescriptor = descriptor;
      } else {
        closeSync(descriptor);
      }
    }

    if (claimedDescriptor !== undefined && running + pending < limit) {
      let released = false;
      const descriptor = claimedDescriptor;

      return {
        lock: {
          release: () => {
            if (!released) {
              released = true;
              closeSync(descriptor);
            }
          },
        },
        pending,
        running,
      };
    }

    if (claimedDescriptor !== undefined) {
      closeSync(claimedDescriptor);
    }

    return { lock: undefined, pending, running };
  }, lockDirectory);
}

export async function claimEmulatorBootSlot({
  adbPath,
  countRunning,
  environment,
  getLimit = getMaxRunningEmulators,
  lockDirectory = DEFAULT_LOCK_DIRECTORY,
  maxWaitMs = MAX_WAIT_MS,
  pollIntervalMs = POLL_INTERVAL_MS,
  signal,
}: Partial<Pick<AndroidToolchain, "adbPath" | "environment">> & {
  countRunning?: () => number;
  getLimit?: () => number;
  lockDirectory?: string;
  maxWaitMs?: number;
  pollIntervalMs?: number;
  signal?: AbortSignal;
}): Promise<EmulatorLock> {
  const resolveRunning =
    countRunning ??
    (() => {
      if (!adbPath || !environment) {
        throw new Error("adbPath and environment are required to count connected emulators.");
      }

      return countConnectedEmulators({ adbPath, environment });
    });

  const deadline = Date.now() + maxWaitMs;
  let lastReported = 0;

  while (Date.now() < deadline) {
    if (signal?.aborted) {
      throw new Error("Cancelled while waiting for an Android emulator slot.");
    }

    const limit = getLimit();
    const attempt = tryClaimBootSlotOnce({ countRunning: resolveRunning, limit, lockDirectory });

    if (attempt.lock) {
      return attempt.lock;
    }

    if (Date.now() - lastReported >= REPORT_INTERVAL_MS) {
      lastReported = Date.now();
      const occupied = attempt.running + attempt.pending;

      process.stderr.write(
        `Waiting for an Android emulator slot (${occupied}/${limit} occupied: ${attempt.running} running, ${attempt.pending} booting).\n`,
      );
    }

    try {
      // oxlint-disable-next-line no-await-in-loop -- polls until a running emulator or pending boot frees a slot
      await sleep(pollIntervalMs, null, { signal });
    } catch {
      if (signal?.aborted) {
        throw new Error("Cancelled while waiting for an Android emulator slot.");
      }
    }
  }

  throw new Error("Timed out waiting for a free Android emulator slot.");
}
