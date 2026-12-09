import { spawnSync } from "node:child_process";
import { applyCommandExit } from "../../../scripts/dev/process.mts";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import {
  type AndroidToolchain,
  getAndroidToolchain,
  listInstalledAvds,
  spawnEmulator,
  stopEmulator,
  waitForBoot,
} from "./emulator-process.mts";
import { getAvdCandidates, waitForEmulatorCapacity } from "./emulator-selection.mts";
import { formatTestEmulatorId } from "./emulators.mts";
import { androidDirectory, runGradleCommand } from "./gradle-command.mts";

type UiTestOptions = { avdName: string | undefined; gradleArgs: string[] };

const APP_PACKAGES_TO_CLEAN = ["com.zoonk.debug", "com.zoonk.debug.test"];
const COMMAND_TIMEOUT_MS = 10_000;

export function parseUiTestOptions({
  arguments: rawArgs,
  environment = process.env,
}: {
  arguments: readonly string[];
  environment?: Record<string, string | undefined>;
}): UiTestOptions {
  const gradleArgs: string[] = [];
  let avdName = environment.ZOONK_TEST_AVD?.trim() || undefined;

  for (let index = 0; index < rawArgs.length; index += 1) {
    const arg = rawArgs[index];

    if (arg === "--avd") {
      const value = rawArgs[index + 1]?.trim();

      if (!value) {
        throw new Error("--avd requires an AVD name.");
      }

      avdName = value;
      index += 1;
    } else if (arg?.startsWith("--avd=")) {
      const value = arg.slice("--avd=".length).trim();

      if (!value) {
        throw new Error("--avd requires an AVD name.");
      }

      avdName = value;
    } else if (arg) {
      gradleArgs.push(arg);
    }
  }

  return { avdName, gradleArgs };
}

function cleanInheritedPackages({
  adbPath,
  environment,
  serial,
}: Pick<AndroidToolchain, "adbPath" | "environment"> & { serial: string }): void {
  // `-read-only` inherits the base AVD's userdata; uninstalling any existing Debug install gives
  // the instrumentation run a clean guest without modifying the base AVD on disk.
  for (const pkg of APP_PACKAGES_TO_CLEAN) {
    spawnSync(adbPath, ["-s", serial, "uninstall", pkg], {
      cwd: androidDirectory,
      encoding: "utf8",
      env: environment,
      stdio: "ignore",
      timeout: COMMAND_TIMEOUT_MS,
    });
  }
}

function getConsoleArgs(gradleArgs: readonly string[]): string[] {
  return gradleArgs.some((arg) => arg.startsWith("--console")) ? [] : ["--console=plain"];
}

async function runConnectedTests({
  gradleArgs,
  serial,
  toolchain,
  turnEnvironment,
}: {
  gradleArgs: readonly string[];
  serial: string;
  toolchain: AndroidToolchain;
  turnEnvironment: Record<string, string> | undefined;
}): Promise<void> {
  // Target the single emulator via ANDROID_SERIAL rather than AGP's `--serial` flag:
  // AGP 9.5.3's DeviceProviderInstrumentTestTask.getFilteredDevices throws
  // UnsupportedOperationException on ImmutableCollection.remove when `--serial` is passed.
  const testResult = await runGradleCommand({
    args: [...getConsoleArgs(gradleArgs), ":app:connectedDebugAndroidTest", ...gradleArgs],
    environment: { ...toolchain.environment, ...turnEnvironment, ANDROID_SERIAL: serial },
    gradleWrapperPath: toolchain.gradleWrapperPath,
  });

  applyCommandExit(testResult);
}

async function runWithDisposableEmulator({
  avdName,
  gradleArgs,
  toolchain,
}: {
  avdName: string;
  gradleArgs: readonly string[];
  toolchain: AndroidToolchain;
}): Promise<void> {
  await waitForEmulatorCapacity(toolchain);
  const turn = await waitForTurn();

  let emulatorPid: number | undefined;
  let serial: string | undefined;
  let cleanedUp = false;

  const cleanUpEmulator = (): void => {
    if (cleanedUp) {
      return;
    }

    cleanedUp = true;

    if (serial || emulatorPid) {
      stopEmulator({
        adbPath: toolchain.adbPath,
        emulatorPid,
        environment: toolchain.environment,
        serial,
      });
    }
  };

  process.once("exit", cleanUpEmulator);

  try {
    process.stdout.write(`Starting disposable test emulator (${avdName})...\n`);

    const started = await spawnEmulator({
      avdName,
      detached: false,
      emulatorPath: toolchain.emulatorPath,
      environment: toolchain.environment,
      headless: true,
      id: formatTestEmulatorId(process.pid),
    });

    emulatorPid = started.emulatorProcess.pid;
    serial = started.serial;
    process.stdout.write(`Waiting for ${avdName} (${serial}) to finish booting...\n`);

    await waitForBoot({
      adbPath: toolchain.adbPath,
      avdName,
      environment: toolchain.environment,
      serial,
    });

    cleanInheritedPackages({
      adbPath: toolchain.adbPath,
      environment: toolchain.environment,
      serial,
    });

    process.stdout.write(`Running instrumented tests on ${avdName} (${serial})...\n`);

    await runConnectedTests({ gradleArgs, serial, toolchain, turnEnvironment: turn?.environment });
  } finally {
    process.off("exit", cleanUpEmulator);
    turn?.release();
    cleanUpEmulator();
  }
}

async function runUiTests(options: UiTestOptions): Promise<void> {
  const toolchain = getAndroidToolchain();
  const explicitSerial = toolchain.environment.ANDROID_SERIAL?.trim() || undefined;
  const installedAvds = explicitSerial ? [] : listInstalledAvds(toolchain);

  const selectedAvd = explicitSerial
    ? undefined
    : getAvdCandidates({ avdName: options.avdName, family: "phone", installedAvds })[0];

  process.stdout.write("Building debug and instrumented test APKs...\n");
  const buildTurn = await waitForTurn();

  try {
    const buildResult = await runGradleCommand({
      args: ["--console=plain", ":app:assembleDebug", ":app:assembleDebugAndroidTest"],
      environment: { ...toolchain.environment, ...buildTurn?.environment },
      gradleWrapperPath: toolchain.gradleWrapperPath,
    });

    if (buildResult.code !== 0 || buildResult.signal) {
      applyCommandExit(buildResult);
      return;
    }
  } finally {
    buildTurn?.release();
  }

  if (explicitSerial) {
    process.stdout.write(`Running instrumented tests on ${explicitSerial}...\n`);
    const turn = await waitForTurn();

    try {
      await runConnectedTests({
        gradleArgs: options.gradleArgs,
        serial: explicitSerial,
        toolchain,
        turnEnvironment: turn?.environment,
      });
    } finally {
      turn?.release();
    }

    return;
  }

  if (!selectedAvd) {
    throw new Error("No installed phone AVD is available for instrumented tests.");
  }

  await runWithDisposableEmulator({
    avdName: selectedAvd,
    gradleArgs: options.gradleArgs,
    toolchain,
  });
}

if (import.meta.main) {
  try {
    await runUiTests(parseUiTestOptions({ arguments: process.argv.slice(2) }));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
