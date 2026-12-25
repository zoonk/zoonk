import { closeSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { openExclusiveLock, tryExclusiveLock } from "../../../scripts/dev/exclusive-lock.mts";
import { type AndroidToolchain } from "./android-toolchain.mts";
import { countConnectedEmulators } from "./emulator-process.mts";

const MAX_EMULATORS = 2;
const POLL_INTERVAL_MS = 2000;
const REPORT_INTERVAL_MS = 30_000;
const MAX_WAIT_MS = 600_000;
const DEFAULT_LOCK_DIRECTORY = path.join(homedir(), ".cache", "zoonk", "emulators");

export type EmulatorLock = { release: () => void };

const NOOP_LOCK: EmulatorLock = { release: () => false };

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

  return { release: () => closeSync(descriptor) };
}

/** Released as soon as `adb` lists the emulator, and again by whoever started it, however the boot ends. */
function bootSlotLock(descriptor: number): EmulatorLock {
  let held = true;

  return {
    release: () => {
      if (held) {
        held = false;
        closeSync(descriptor);
      }
    },
  };
}

function tryClaimBootSlotOnce({
  countRunning,
  lockDirectory,
}: {
  countRunning: () => number;
  lockDirectory: string;
}):
  | { lock: EmulatorLock; pending: number; running: number }
  | { lock: undefined; pending: number; running: number } {
  return underChoosingLock(() => {
    if (process.platform !== "darwin") {
      const running = countRunning();

      return running < MAX_EMULATORS
        ? { lock: NOOP_LOCK, pending: 0, running }
        : { lock: undefined, pending: 0, running };
    }

    let pending = 0;
    let claimedDescriptor: number | undefined;

    for (let slot = 0; slot < MAX_EMULATORS; slot += 1) {
      const descriptor = tryExclusiveLock(path.join(lockDirectory, `boot-${slot}`));

      if (descriptor === undefined) {
        pending += 1;
      } else if (claimedDescriptor === undefined) {
        claimedDescriptor = descriptor;
      } else {
        closeSync(descriptor);
      }
    }

    // Counted after the slots: a boot frees its slot once `adb` lists its emulator, so it's never in neither.
    const running = countRunning();

    if (claimedDescriptor !== undefined && running + pending < MAX_EMULATORS) {
      return { lock: bootSlotLock(claimedDescriptor), pending, running };
    }

    if (claimedDescriptor !== undefined) {
      closeSync(claimedDescriptor);
    }

    return { lock: undefined, pending, running };
  }, lockDirectory);
}

export async function claimEmulatorBootSlot({
  adbPath,
  environment,
  countRunning = () => countConnectedEmulators({ adbPath, environment }),
  lockDirectory = DEFAULT_LOCK_DIRECTORY,
  maxWaitMs = MAX_WAIT_MS,
  pollIntervalMs = POLL_INTERVAL_MS,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & {
  countRunning?: () => number;
  lockDirectory?: string;
  maxWaitMs?: number;
  pollIntervalMs?: number;
}): Promise<EmulatorLock> {
  const deadline = Date.now() + maxWaitMs;
  let lastReported = 0;

  while (Date.now() < deadline) {
    const attempt = tryClaimBootSlotOnce({ countRunning, lockDirectory });

    if (attempt.lock) {
      return attempt.lock;
    }

    if (Date.now() - lastReported >= REPORT_INTERVAL_MS) {
      lastReported = Date.now();
      const occupied = attempt.running + attempt.pending;

      process.stderr.write(
        `Waiting for an Android emulator slot (${occupied}/${MAX_EMULATORS} occupied: ${attempt.running} running, ${attempt.pending} booting).\n`,
      );
    }

    // oxlint-disable-next-line no-await-in-loop -- polls until a running emulator or pending boot frees a slot
    await sleep(pollIntervalMs);
  }

  throw new Error("Timed out waiting for a free Android emulator slot.");
}
