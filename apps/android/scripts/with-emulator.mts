import { constants } from "node:os";
import { applyCommandExit } from "../../../scripts/dev/process.mts";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import { type AndroidToolchain, getAndroidToolchain } from "./android-toolchain.mts";
import { tuneInstalledAvdConfigs } from "./avd-config.mts";
import { claimEmulatorBootSlot } from "./emulator-locks.mts";
import {
  assertEmulatorMatchesId,
  listInstalledAvds,
  spawnEmulator,
  stopEmulator,
  uninstallPackages,
  waitForBoot,
} from "./emulator-process.mts";
import { selectTestAvd } from "./emulator-selection.mts";
import { formatTestEmulatorId } from "./emulators.mts";
import {
  type UiTestOptions,
  filterPrebuildGradleArgs,
  getConsoleArgs,
  isDryRunGradleArgs,
  parseUiTestOptions,
  runGradleCommand,
} from "./gradle-command.mts";

const APP_PACKAGES_TO_CLEAN = ["com.zoonk.debug", "com.zoonk.debug.test"];
const SIGNAL_EXIT_BASE = 128;

async function runConnectedTests({
  gradleArgs,
  serial,
  toolchain,
  turnEnvironment,
}: {
  gradleArgs: readonly string[];
  serial?: string;
  toolchain: AndroidToolchain;
  turnEnvironment: Record<string, string> | undefined;
}): Promise<void> {
  // Target the single emulator via ANDROID_SERIAL rather than AGP's `--serial` flag:
  // AGP 9.5.3's DeviceProviderInstrumentTestTask.getFilteredDevices throws
  // UnsupportedOperationException on ImmutableCollection.remove when `--serial` is passed.
  const testResult = await runGradleCommand({
    args: [...getConsoleArgs(gradleArgs), ":app:connectedDebugAndroidTest", ...gradleArgs],
    environment: {
      ...toolchain.environment,
      ...turnEnvironment,
      ...(serial ? { ANDROID_SERIAL: serial } : {}),
    },
    gradleWrapperPath: toolchain.gradleWrapperPath,
  });

  applyCommandExit(testResult);
}

async function bootDisposableTestEmulator({
  avdName,
  onSpawn,
  signal,
  testId,
  toolchain,
}: {
  avdName: string;
  onSpawn: (pid: number) => void;
  signal: AbortSignal;
  testId: string;
  toolchain: AndroidToolchain;
}): Promise<{
  emulatorProcess: Awaited<ReturnType<typeof spawnEmulator>>["emulatorProcess"];
  serial: string;
}> {
  process.stdout.write(`Starting disposable test emulator (${avdName})...\n`);

  const started = await spawnEmulator({
    avdName,
    detached: false,
    emulatorPath: toolchain.emulatorPath,
    environment: toolchain.environment,
    headless: true,
    id: testId,
    onSpawn,
    signal,
  });

  process.stdout.write(`Waiting for ${avdName} (${started.serial}) to finish booting...\n`);

  await waitForBoot({
    adbPath: toolchain.adbPath,
    avdName,
    emulatorProcess: started.emulatorProcess,
    environment: toolchain.environment,
    expectedId: testId,
    serial: started.serial,
    signal,
  });

  return started;
}

function createEmulatorCleanup({
  testId,
  toolchain,
}: {
  testId: string;
  toolchain: AndroidToolchain;
}) {
  const controller = new AbortController();
  let emulatorPid: number | undefined;
  let serial: string | undefined;
  let cleanedUp = false;
  let receivedSignal: NodeJS.Signals | undefined;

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
        expectedId: testId,
        serial,
      });
    }
  };

  const onSignal = (signal: NodeJS.Signals): void => {
    receivedSignal = signal;
    controller.abort();
    cleanUpEmulator();
  };

  process.once("exit", cleanUpEmulator);
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  return {
    detach: () => {
      process.off("exit", cleanUpEmulator);
      process.off("SIGINT", onSignal);
      process.off("SIGTERM", onSignal);
      cleanUpEmulator();

      if (receivedSignal) {
        const code = constants.signals[receivedSignal];
        process.exitCode = code ? SIGNAL_EXIT_BASE + code : 1;
      }
    },
    setPid: (pid: number | undefined) => {
      emulatorPid = pid;
    },
    setSerial: (nextSerial: string) => {
      serial = nextSerial;
    },
    signal: controller.signal,
  };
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
  const testId = formatTestEmulatorId(process.pid);
  let bootSlot: Awaited<ReturnType<typeof claimEmulatorBootSlot>> | undefined;
  let turn: Awaited<ReturnType<typeof waitForTurn>> | undefined;
  let cleanup: ReturnType<typeof createEmulatorCleanup> | undefined;

  try {
    bootSlot = await claimEmulatorBootSlot({
      adbPath: toolchain.adbPath,
      environment: toolchain.environment,
    });

    turn = await waitForTurn();
    cleanup = createEmulatorCleanup({ testId, toolchain });

    const started = await bootDisposableTestEmulator({
      avdName,
      onSpawn: cleanup.setPid,
      signal: cleanup.signal,
      testId,
      toolchain,
    });

    cleanup.setPid(started.emulatorProcess.pid);
    cleanup.setSerial(started.serial);
    bootSlot.release();
    bootSlot = undefined;

    assertEmulatorMatchesId({
      adbPath: toolchain.adbPath,
      emulatorProcess: started.emulatorProcess,
      expectedId: testId,
      serial: started.serial,
    });

    // `-read-only` inherits the base AVD's userdata; remove existing Debug packages for a clean run.
    uninstallPackages({
      adbPath: toolchain.adbPath,
      environment: toolchain.environment,
      packages: APP_PACKAGES_TO_CLEAN,
      serial: started.serial,
    });

    assertEmulatorMatchesId({
      adbPath: toolchain.adbPath,
      emulatorProcess: started.emulatorProcess,
      expectedId: testId,
      serial: started.serial,
    });

    process.stdout.write(`Running instrumented tests on ${avdName} (${started.serial})...\n`);

    await runConnectedTests({
      gradleArgs,
      serial: started.serial,
      toolchain,
      turnEnvironment: turn?.environment,
    });
  } finally {
    bootSlot?.release();
    turn?.release();
    cleanup?.detach();
  }
}

async function prebuildTestApks({
  gradleArgs,
  toolchain,
}: {
  gradleArgs: readonly string[];
  toolchain: AndroidToolchain;
}): Promise<boolean> {
  process.stdout.write("Building debug and instrumented test APKs...\n");
  const buildTurn = await waitForTurn();
  const prebuildArgs = filterPrebuildGradleArgs(gradleArgs);

  try {
    const buildResult = await runGradleCommand({
      args: [
        ...getConsoleArgs(prebuildArgs),
        ":app:assembleDebug",
        ":app:assembleDebugAndroidTest",
        ...prebuildArgs,
      ],
      environment: { ...toolchain.environment, ...buildTurn?.environment },
      gradleWrapperPath: toolchain.gradleWrapperPath,
    });

    if (buildResult.code !== 0 || buildResult.signal) {
      applyCommandExit(buildResult);
      return false;
    }

    return true;
  } finally {
    buildTurn?.release();
  }
}

async function runConnectedWithTurn({
  gradleArgs,
  serial,
  toolchain,
}: {
  gradleArgs: readonly string[];
  serial?: string;
  toolchain: AndroidToolchain;
}): Promise<void> {
  const turn = await waitForTurn();

  try {
    await runConnectedTests({ gradleArgs, serial, toolchain, turnEnvironment: turn?.environment });
  } finally {
    turn?.release();
  }
}

async function runUiTests(options: UiTestOptions): Promise<void> {
  const toolchain = getAndroidToolchain();

  if (isDryRunGradleArgs(options.gradleArgs)) {
    await runConnectedWithTurn({ gradleArgs: options.gradleArgs, toolchain });
    return;
  }

  const explicitSerial = toolchain.environment.ANDROID_SERIAL?.trim() || undefined;
  const installedAvds = explicitSerial ? [] : listInstalledAvds(toolchain);

  if (!explicitSerial) {
    tuneInstalledAvdConfigs({ environment: toolchain.environment });
  }

  const selectedAvd = explicitSerial
    ? undefined
    : selectTestAvd({ avdName: options.avdName, installedAvds });

  if (!(await prebuildTestApks({ gradleArgs: options.gradleArgs, toolchain }))) {
    return;
  }

  if (explicitSerial) {
    process.stdout.write(`Running instrumented tests on ${explicitSerial}...\n`);

    await runConnectedWithTurn({
      gradleArgs: options.gradleArgs,
      serial: explicitSerial,
      toolchain,
    });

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
