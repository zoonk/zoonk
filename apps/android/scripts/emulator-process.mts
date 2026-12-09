import { type ChildProcess, type SpawnSyncReturns, spawn, spawnSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { platform } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { startConsolePortListener } from "./console-port-listener.mts";
import {
  emulatorLaunchArguments,
  getAdbPath,
  getAndroidSdkDirectory,
  getEmulatorId,
  getEmulatorPath,
  isProcessRunning,
  parseConnectedEmulator,
} from "./emulators.mts";
import { androidDirectory } from "./gradle-command.mts";

export type AndroidToolchain = {
  adbPath: string;
  emulatorPath: string;
  environment: NodeJS.ProcessEnv;
  gradleWrapperPath: string;
};

export type RunningEmulator = { avdId: string | undefined; avdName: string; serial: string };

type CommandOptions = {
  arguments: readonly string[];
  command: string;
  environment: NodeJS.ProcessEnv;
  timeoutMs?: number;
  workingDirectory: string;
};

const BOOT_TIMEOUT_MS = 180_000;
const COMMAND_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 2000;
const MAX_STDERR_BYTES = 4096;

function executeCommand({
  arguments: commandArguments,
  command,
  environment,
  timeoutMs,
  workingDirectory,
}: CommandOptions): SpawnSyncReturns<string> {
  return spawnSync(command, [...commandArguments], {
    cwd: workingDirectory,
    encoding: "utf8",
    env: environment,
    stdio: "pipe",
    timeout: timeoutMs ?? 0,
  });
}

function getCommandError({
  options,
  result,
}: {
  options: CommandOptions;
  result: SpawnSyncReturns<string>;
}): Error {
  const commandLabel = [options.command, ...options.arguments].join(" ");

  if (result.error) {
    return new Error(`Failed to run ${commandLabel}: ${result.error.message}`);
  }

  const output = [result.stderr, result.stdout]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .join("\n")
    .trim();

  const details = output ? `\n${output}` : "";
  return new Error(`${commandLabel} exited with status ${result.status ?? 1}.${details}`);
}

function readCommand(options: CommandOptions): string {
  const result = executeCommand(options);

  if (result.error || result.status !== 0) {
    throw getCommandError({ options, result });
  }

  return result.stdout.trim();
}

function tryReadCommand(options: CommandOptions): string | undefined {
  const result = executeCommand(options);

  if (result.error || result.status !== 0) {
    return undefined;
  }

  return result.stdout.trim();
}

export function runSyncCommand(options: CommandOptions): void {
  const result = spawnSync(options.command, [...options.arguments], {
    cwd: options.workingDirectory,
    encoding: "utf8",
    env: options.environment,
    stdio: "inherit",
  });

  if (result.error || result.status !== 0) {
    throw getCommandError({ options, result });
  }
}

function assertExecutable({
  filePath,
  hint,
  label,
}: {
  filePath: string;
  hint: string;
  label: string;
}): void {
  try {
    accessSync(filePath, constants.F_OK);
    accessSync(filePath, constants.X_OK);
  } catch {
    throw new Error(`${label} was not found or is not executable at ${filePath}. ${hint}`);
  }
}

export function getAndroidToolchain(): AndroidToolchain {
  const sdkDirectory = getAndroidSdkDirectory();
  const isWindows = platform() === "win32";
  const adbPath = getAdbPath(sdkDirectory);
  const emulatorPath = getEmulatorPath(sdkDirectory);
  const gradleWrapperPath = path.join(androidDirectory, isWindows ? "gradlew.bat" : "gradlew");

  const sdkHint =
    "Install the required Android SDK tools or correct ANDROID_HOME/ANDROID_SDK_ROOT.";

  assertExecutable({ filePath: adbPath, hint: sdkHint, label: "adb" });
  assertExecutable({ filePath: emulatorPath, hint: sdkHint, label: "Android Emulator" });

  assertExecutable({
    filePath: gradleWrapperPath,
    hint: isWindows
      ? "Restore apps/android/gradlew.bat."
      : "Restore apps/android/gradlew and make it executable with chmod +x.",
    label: "Gradle wrapper",
  });

  return {
    adbPath,
    emulatorPath,
    environment: { ...process.env, ANDROID_HOME: sdkDirectory, ANDROID_SDK_ROOT: sdkDirectory },
    gradleWrapperPath,
  };
}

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
    const nameOutput = tryReadCommand({
      arguments: ["-s", serial, "emu", "avd", "name"],
      command: adbPath,
      environment,
      timeoutMs: COMMAND_TIMEOUT_MS,
      workingDirectory: androidDirectory,
    });

    const avdName = nameOutput
      ?.split(/\r?\n/u)
      .map((line) => line.trim())
      .find((line) => line.length > 0 && line !== "OK" && !line.startsWith("KO:"));

    return avdName ? [{ avdId: getEmulatorId({ adb: adbPath, serial }), avdName, serial }] : [];
  });
}

export async function spawnEmulator({
  avdName,
  detached,
  emulatorPath,
  environment,
  headless,
  id,
}: Pick<AndroidToolchain, "emulatorPath" | "environment"> & {
  avdName: string;
  detached: boolean;
  headless: boolean;
  id?: string;
}): Promise<{ emulatorProcess: ChildProcess; serial: string }> {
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
    env: environment,
    stdio: ["ignore", "ignore", "pipe"],
  });

  let stderrTail = "";

  emulatorProcess.stderr?.on("data", (chunk: Buffer) => {
    stderrTail = `${stderrTail}${chunk.toString("utf8")}`.slice(-MAX_STDERR_BYTES);
  });

  try {
    const serial = await listener.waitForSerial(emulatorProcess);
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

export async function waitForBoot({
  adbPath,
  avdName,
  environment,
  serial,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & {
  avdName: string;
  serial: string;
}): Promise<void> {
  const deadline = Date.now() + BOOT_TIMEOUT_MS;

  while (Date.now() < deadline) {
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

    if (deviceState === "device" && bootCompleted === "1") {
      return;
    }

    // oxlint-disable-next-line no-await-in-loop -- polls until Android finishes booting
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(
    `Timed out after ${BOOT_TIMEOUT_MS / 1000} seconds waiting for AVD "${avdName}" (${serial}) to finish booting.`,
  );
}

export function stopEmulator({
  adbPath,
  emulatorPid,
  environment,
  serial,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & {
  emulatorPid?: number;
  serial?: string;
}): void {
  if (serial) {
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
