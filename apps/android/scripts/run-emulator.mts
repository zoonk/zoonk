import { accessSync, constants } from "node:fs";
import path from "node:path";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import { androidDeviceClaims } from "./android-device-claims.mts";
import {
  type AndroidToolchain,
  getAndroidToolchain,
  runSyncCommand,
} from "./android-toolchain.mts";
import { tuneInstalledAvdConfigs } from "./avd-config.mts";
import {
  type EmulatorLock,
  claimEmulatorBootSlot,
  tryLockEmulatorSerial,
  underChoosingLock,
} from "./emulator-locks.mts";
import {
  listInstalledAvds,
  listRunningEmulators,
  spawnEmulator,
  waitForBoot,
} from "./emulator-process.mts";
import {
  type DeviceFamily,
  getAvdCandidates,
  selectInteractiveEmulator,
} from "./emulator-selection.mts";
import { formatHeadlessEmulatorId, prepareEmulatorForLaunch } from "./emulators.mts";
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

function tryReserveReusableEmulator({
  avdName,
  family,
  installedAvds,
  toolchain,
}: {
  avdName: string | undefined;
  family: DeviceFamily;
  installedAvds: readonly string[];
  toolchain: AndroidToolchain;
}): { avdName: string; lock?: EmulatorLock; serial?: string } {
  return underChoosingLock(() => {
    const runningEmulators = listRunningEmulators(toolchain);
    const claimedSerials = androidDeviceClaims(toolchain.environment);
    const lockedSerials = new Set<string>();

    for (;;) {
      const selection = selectInteractiveEmulator({
        avdName,
        claimedSerials,
        family,
        headless: false,
        installedAvds,
        lockedSerials,
        runningEmulators,
      });

      if (!selection.serial) {
        return { avdName: selection.avdName };
      }

      const lock = tryLockEmulatorSerial(selection.serial);

      if (lock) {
        return { avdName: selection.avdName, lock, serial: selection.serial };
      }

      lockedSerials.add(selection.serial.toLowerCase());
    }
  });
}

async function startNewEmulator({
  avdName,
  headless,
  toolchain,
}: {
  avdName: string;
  headless: boolean;
  toolchain: AndroidToolchain;
}): Promise<string> {
  const bootSlot = await claimEmulatorBootSlot(toolchain);
  let turn: Awaited<ReturnType<typeof waitForTurn>> | undefined;

  try {
    turn = await waitForTurn();
    process.stdout.write(`Starting ${avdName}${headless ? " (headless, read-only)" : ""}...\n`);

    const { serial } = await spawnEmulator({
      avdName,
      detached: true,
      emulatorPath: toolchain.emulatorPath,
      environment: toolchain.environment,
      headless,
      id: headless ? formatHeadlessEmulatorId(process.pid) : undefined,
    });

    process.stdout.write(`Waiting for ${avdName} (${serial}) to finish booting...\n`);

    await waitForBoot({
      adbPath: toolchain.adbPath,
      avdName,
      environment: toolchain.environment,
      serial,
    });

    return serial;
  } finally {
    turn?.release();
    bootSlot.release();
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
  tuneInstalledAvdConfigs({ environment: toolchain.environment });
  const installedAvds = listInstalledAvds(toolchain);

  getAvdCandidates({ avdName: options.avdName, family: options.family, installedAvds });

  await buildApp(toolchain);

  const reserved = options.headless
    ? selectInteractiveEmulator({
        avdName: options.avdName,
        family: options.family,
        headless: true,
        installedAvds,
        runningEmulators: [],
      })
    : tryReserveReusableEmulator({
        avdName: options.avdName,
        family: options.family,
        installedAvds,
        toolchain,
      });

  const serialLock = "lock" in reserved ? reserved.lock : undefined;

  try {
    let serial: string;

    if (reserved.serial) {
      serial = reserved.serial;
      process.stdout.write(`Reusing ${reserved.avdName} (${serial}).\n`);

      await waitForBoot({
        adbPath: toolchain.adbPath,
        avdName: reserved.avdName,
        environment: toolchain.environment,
        serial,
      });
    } else {
      serial = await startNewEmulator({
        avdName: reserved.avdName,
        headless: options.headless,
        toolchain,
      });
    }

    prepareEmulatorForLaunch({ adb: toolchain.adbPath, serial });
    installAndLaunchApp({ adbPath: toolchain.adbPath, environment: toolchain.environment, serial });
    process.stdout.write(`Zoonk is running on ${reserved.avdName} (${serial}).\n`);
  } finally {
    serialLock?.release();
  }
}

if (import.meta.main) {
  try {
    await runAndroidApp(parseCliOptions(process.argv.slice(2)));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
