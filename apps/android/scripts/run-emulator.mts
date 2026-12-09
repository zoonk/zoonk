import { accessSync, constants } from "node:fs";
import path from "node:path";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import {
  type AndroidToolchain,
  getAndroidToolchain,
  listInstalledAvds,
  listRunningEmulators,
  runSyncCommand,
  spawnEmulator,
  waitForBoot,
} from "./emulator-process.mts";
import {
  type DeviceFamily,
  getAvdCandidates,
  selectInteractiveEmulator,
  waitForEmulatorCapacity,
} from "./emulator-selection.mts";
import { prepareEmulatorForLaunch } from "./emulators.mts";
import { androidDirectory, runGradleCommand } from "./gradle-command.mts";

type CliOptions = { avdName: string | undefined; family: DeviceFamily; headless: boolean };

const APP_COMPONENT = "com.zoonk.debug/com.zoonk.android.MainActivity";
const APK_FILE_NAME = "app-debug.apk";

const apkPath = path.join(
  androidDirectory,
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  APK_FILE_NAME,
);

function getDeviceFamily(value: string | undefined): DeviceFamily {
  if (value === "phone" || value === "tablet") {
    return value;
  }

  throw new Error("Usage: run-emulator.mts <phone|tablet> [--headless] [exact-avd-name]");
}

export function parseCliOptions(arguments_: readonly string[]): CliOptions {
  const withoutSeparator = arguments_.filter((arg, index) => !(index === 1 && arg === "--"));
  const family = getDeviceFamily(withoutSeparator[0]);
  const rest = withoutSeparator.slice(1);
  const headless = rest.includes("--headless");
  const positional = rest.filter((arg) => arg !== "--headless");

  if (positional.length > 1) {
    throw new Error("Usage: run-emulator.mts <phone|tablet> [--headless] [exact-avd-name]");
  }

  const avdName = positional[0]?.trim();

  if (positional.length === 1 && !avdName) {
    throw new Error("The optional AVD name cannot be empty.");
  }

  return { avdName, family, headless };
}

function assertReadableFile({ filePath, label }: { filePath: string; label: string }): void {
  try {
    accessSync(filePath, constants.F_OK);
    accessSync(filePath, constants.R_OK);
  } catch {
    throw new Error(
      `${label} was not found at ${filePath}. The Android build may not have completed.`,
    );
  }
}

async function buildApp({ environment, gradleWrapperPath }: AndroidToolchain): Promise<void> {
  process.stdout.write("Building the Android debug APK...\n");
  const turn = await waitForTurn();

  try {
    const result = await runGradleCommand({
      args: [":app:assembleDebug"],
      environment: { ...environment, ...turn?.environment },
      gradleWrapperPath,
    });

    if (result.code !== 0 || result.signal) {
      const detail = result.signal ? `signal ${result.signal}` : `status ${result.code ?? 1}`;
      throw new Error(`Gradle :app:assembleDebug exited with ${detail}.`);
    }
  } finally {
    turn?.release();
  }

  assertReadableFile({ filePath: apkPath, label: "Debug APK" });
}

async function getOrStartEmulator({
  avdName,
  headless,
  serial,
  toolchain,
}: {
  avdName: string;
  headless: boolean;
  serial: string | undefined;
  toolchain: AndroidToolchain;
}): Promise<string> {
  if (serial) {
    process.stdout.write(`Reusing ${avdName} (${serial}).\n`);
    return serial;
  }

  await waitForEmulatorCapacity(toolchain);
  const turn = await waitForTurn();

  try {
    process.stdout.write(`Starting ${avdName}${headless ? " (headless, read-only)" : ""}...\n`);

    const { serial: startedSerial } = await spawnEmulator({
      avdName,
      detached: true,
      emulatorPath: toolchain.emulatorPath,
      environment: toolchain.environment,
      headless,
    });

    process.stdout.write(`Waiting for ${avdName} (${startedSerial}) to finish booting...\n`);

    await waitForBoot({
      adbPath: toolchain.adbPath,
      avdName,
      environment: toolchain.environment,
      serial: startedSerial,
    });

    return startedSerial;
  } finally {
    turn?.release();
  }
}

function installAndLaunchApp({
  adbPath,
  environment,
  serial,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & { serial: string }): void {
  process.stdout.write(`Installing ${APK_FILE_NAME} on ${serial}...\n`);

  runSyncCommand({
    // -g grants the debug build's local network permission, which Android 17 requires to reach the Mac's API.
    arguments: ["-s", serial, "install", "-r", "-g", apkPath],
    command: adbPath,
    environment,
    workingDirectory: androidDirectory,
  });

  runSyncCommand({
    arguments: ["-s", serial, "shell", "am", "start", "-n", APP_COMPONENT],
    command: adbPath,
    environment,
    workingDirectory: androidDirectory,
  });
}

async function runAndroidApp(options: CliOptions): Promise<void> {
  const toolchain = getAndroidToolchain();
  const installedAvds = listInstalledAvds(toolchain);

  getAvdCandidates({ avdName: options.avdName, family: options.family, installedAvds });

  await buildApp(toolchain);

  const runningEmulators = listRunningEmulators(toolchain);

  const selection = selectInteractiveEmulator({
    avdName: options.avdName,
    family: options.family,
    installedAvds,
    runningEmulators,
  });

  const serial = await getOrStartEmulator({
    avdName: selection.avdName,
    headless: options.headless,
    serial: selection.serial,
    toolchain,
  });

  prepareEmulatorForLaunch({ adb: toolchain.adbPath, serial });
  installAndLaunchApp({ adbPath: toolchain.adbPath, environment: toolchain.environment, serial });
  process.stdout.write(`Zoonk is running on ${selection.avdName} (${serial}).\n`);
}

if (import.meta.main) {
  try {
    await runAndroidApp(parseCliOptions(process.argv.slice(2)));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
