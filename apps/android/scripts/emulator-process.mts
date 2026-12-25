import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { type AndroidToolchain, readCommand, tryReadCommand } from "./android-toolchain.mts";
import { startConsolePortListener } from "./console-port-listener.mts";
import {
  emulatorLaunchArguments,
  isProcessRunning,
  parseConnectedEmulator,
  readAvdField,
} from "./emulators.mts";
import { androidDirectory } from "./gradle-command.mts";

export type RunningEmulator = { avdId: string | undefined; avdName: string; serial: string };

const BOOT_TIMEOUT_MS = 180_000;
const UNLOCK_GRACE_MS = 30_000;
const COMMAND_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 2000;
const MAX_STDERR_BYTES = 4096;

/**
 * Emulators find their shared network helper, `netsimd`, through `netsim.ini` in `TMPDIR`. macOS
 * deletes temp files after three days while the helper keeps its lock, and every later boot then
 * hangs until the emulator kills itself, so ours keep that file where nothing cleans up.
 */
const EMULATOR_TEMP_DIRECTORY = path.join(homedir(), ".cache", "zoonk", "emulators", "tmp");

export function listInstalledAvds({
  emulatorPath,
  environment,
}: Pick<AndroidToolchain, "emulatorPath" | "environment">): string[] {
  const output = readCommand({
    arguments: ["-list-avds"],
    command: emulatorPath,
    environment,
    workingDirectory: androidDirectory,
  });

  const avdNames = output
    .split(/\r?\n/u)
    .map((avdName) => avdName.trim())
    .filter(Boolean)
    .toSorted((left, right) => left.localeCompare(right, undefined, { numeric: true }));

  if (avdNames.length === 0) {
    throw new Error(
      "No Android Virtual Devices are installed. Create a phone or tablet AVD in Android Studio's Device Manager, then try again.",
    );
  }

  return avdNames;
}

function listConnectedEmulators({
  adbPath,
  environment,
}: Pick<AndroidToolchain, "adbPath" | "environment">): { serial: string }[] {
  const output = readCommand({
    arguments: ["devices"],
    command: adbPath,
    environment,
    timeoutMs: COMMAND_TIMEOUT_MS,
    workingDirectory: androidDirectory,
  });

  return output.split(/\r?\n/u).flatMap((line) => parseConnectedEmulator(line));
}

export function countConnectedEmulators(
  options: Pick<AndroidToolchain, "adbPath" | "environment">,
): number {
  return listConnectedEmulators(options).length;
}

export function listRunningEmulators({
  adbPath,
  environment,
}: Pick<AndroidToolchain, "adbPath" | "environment">): RunningEmulator[] {
  return listConnectedEmulators({ adbPath, environment }).flatMap(({ serial }) => {
    const avdName = readAvdField({ adb: adbPath, field: "name", serial });

    if (!avdName) {
      return [];
    }

    const avdId = readAvdField({ adb: adbPath, field: "id", serial });
    return [{ avdId, avdName, serial }];
  });
}

export async function spawnEmulator({
  avdName,
  detached,
  emulatorPath,
  environment,
  headless,
  id,
  onSpawn,
  signal,
}: Pick<AndroidToolchain, "emulatorPath" | "environment"> & {
  avdName: string;
  detached: boolean;
  headless: boolean;
  id?: string;
  onSpawn?: (pid: number) => void;
  signal?: AbortSignal;
}): Promise<{ emulatorProcess: ChildProcess; serial: string }> {
  mkdirSync(EMULATOR_TEMP_DIRECTORY, { recursive: true });
  const listener = await startConsolePortListener();

  const args = emulatorLaunchArguments({
    avdName,
    environment,
    headless,
    id,
    reportConsolePort: listener.port,
  });

  const emulatorProcess = spawn(emulatorPath, args, {
    cwd: androidDirectory,
    detached,
    env: { ...environment, TMPDIR: EMULATOR_TEMP_DIRECTORY },
    stdio: ["ignore", "ignore", "pipe"],
  });

  if (emulatorProcess.pid !== undefined) {
    onSpawn?.(emulatorProcess.pid);
  }

  let stderrTail = "";

  emulatorProcess.stderr?.on("data", (chunk: Buffer) => {
    stderrTail = `${stderrTail}${chunk.toString("utf8")}`.slice(-MAX_STDERR_BYTES);
  });

  try {
    const serial = await listener.waitForSerial(emulatorProcess, signal);
    emulatorProcess.stderr?.resume();

    if (detached) {
      emulatorProcess.stderr?.destroy();
      emulatorProcess.unref();
    }

    return { emulatorProcess, serial };
  } catch (error) {
    listener.close();

    if (emulatorProcess.exitCode === null && !emulatorProcess.killed) {
      emulatorProcess.kill("SIGTERM");
    }

    const details = stderrTail.trim();
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(details ? `${message}\n${details}` : message, { cause: error });
  }
}

function assertEmulatorAlive(
  emulatorProcess: ChildProcess | undefined,
  avdName: string,
  serial: string,
): void {
  if (!emulatorProcess) {
    return;
  }

  if (emulatorProcess.exitCode !== null || emulatorProcess.signalCode !== null) {
    const detail = emulatorProcess.signalCode
      ? `signal ${emulatorProcess.signalCode}`
      : `status ${emulatorProcess.exitCode ?? 1}`;

    throw new Error(`Android Emulator "${avdName}" (${serial}) exited with ${detail}.`);
  }
}

export function assertEmulatorMatchesId({
  adbPath,
  emulatorProcess,
  expectedId,
  serial,
}: {
  adbPath: string;
  emulatorProcess?: ChildProcess;
  expectedId: string;
  serial: string;
}): void {
  assertEmulatorAlive(emulatorProcess, expectedId, serial);
  const actualId = readAvdField({ adb: adbPath, field: "id", serial });

  if (actualId !== expectedId) {
    throw new Error(
      `Emulator ${serial} is no longer owned by this run (expected id "${expectedId}", got "${actualId ?? "none"}").`,
    );
  }
}

export async function waitForBoot({
  adbPath,
  avdName,
  emulatorProcess,
  environment,
  expectedId,
  onListed,
  serial,
  signal,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & {
  avdName: string;
  emulatorProcess?: ChildProcess;
  expectedId?: string;
  /** Called on each check once `adb` lists the emulator, long before it finishes booting. */
  onListed?: () => void;
  serial: string;
  signal?: AbortSignal;
}): Promise<void> {
  const deadline = Date.now() + BOOT_TIMEOUT_MS;
  let bootCompletedAt: number | undefined;

  while (Date.now() < deadline) {
    if (signal?.aborted) {
      throw new Error(`Cancelled while waiting for AVD "${avdName}" (${serial}) to boot.`);
    }

    assertEmulatorAlive(emulatorProcess, avdName, serial);

    const devices = tryReadCommand({
      arguments: ["devices"],
      command: adbPath,
      environment,
      timeoutMs: COMMAND_TIMEOUT_MS,
      workingDirectory: androidDirectory,
    });

    if (devices?.split(/\r?\n/u).some((line) => line.split(/\s+/u)[0] === serial)) {
      onListed?.();
    }

    const deviceState = tryReadCommand({
      arguments: ["-s", serial, "get-state"],
      command: adbPath,
      environment,
      timeoutMs: COMMAND_TIMEOUT_MS,
      workingDirectory: androidDirectory,
    });

    const bootCompleted = tryReadCommand({
      arguments: ["-s", serial, "shell", "getprop", "sys.boot_completed"],
      command: adbPath,
      environment,
      timeoutMs: COMMAND_TIMEOUT_MS,
      workingDirectory: androidDirectory,
    });

    const userUnlocked =
      tryReadCommand({
        arguments: ["-s", serial, "shell", "am", "get-started-user-state", "0"],
        command: adbPath,
        environment,
        timeoutMs: COMMAND_TIMEOUT_MS,
        workingDirectory: androidDirectory,
      }) === "RUNNING_UNLOCKED";

    if (deviceState === "device" && bootCompleted === "1") {
      if (expectedId) {
        assertEmulatorMatchesId({ adbPath, emulatorProcess, expectedId, serial });
      }

      if (userUnlocked) {
        return;
      }

      bootCompletedAt ??= Date.now();

      if (Date.now() - bootCompletedAt > UNLOCK_GRACE_MS) {
        throw new Error(
          `AVD "${avdName}" (${serial}) has a screen lock, so Android won't start the app until someone unlocks it. Boot another AVD by name, or remove the lock in a writable boot: adb -s ${serial} shell locksettings clear --old <PIN>.`,
        );
      }
    }

    // oxlint-disable-next-line no-await-in-loop -- polls until Android finishes booting
    await sleep(POLL_INTERVAL_MS, null, { signal }).catch(() => null);
  }

  throw new Error(
    `Timed out after ${BOOT_TIMEOUT_MS / 1000} seconds waiting for AVD "${avdName}" (${serial}) to finish booting.`,
  );
}

export function uninstallPackages({
  adbPath,
  environment,
  packages,
  serial,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & {
  packages: readonly string[];
  serial: string;
}): void {
  for (const pkg of packages) {
    spawnSync(adbPath, ["-s", serial, "uninstall", pkg], {
      cwd: androidDirectory,
      encoding: "utf8",
      env: environment,
      stdio: "ignore",
      timeout: COMMAND_TIMEOUT_MS,
    });
  }
}

export function stopEmulator({
  adbPath,
  emulatorPid,
  environment,
  expectedId,
  serial,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & {
  emulatorPid?: number;
  expectedId?: string;
  serial?: string;
}): void {
  const canKillSerial =
    serial !== undefined &&
    (!expectedId || readAvdField({ adb: adbPath, field: "id", serial }) === expectedId);

  if (canKillSerial) {
    spawnSync(adbPath, ["-s", serial, "emu", "kill"], {
      cwd: androidDirectory,
      encoding: "utf8",
      env: environment,
      stdio: "ignore",
      timeout: COMMAND_TIMEOUT_MS,
    });
  }

  if (emulatorPid && isProcessRunning(emulatorPid)) {
    try {
      process.kill(emulatorPid, "SIGTERM");
    } catch {
      // Process exited between the liveness check and signal delivery.
    }
  }
}
