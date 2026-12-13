import { spawnSync } from "node:child_process";
import { constants } from "node:os";
import { applyCommandExit } from "../../../scripts/dev/process.mts";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import { type AndroidToolchain, getAndroidToolchain } from "./android-toolchain.mts";
import { claimEmulatorBootSlot } from "./emulator-locks.mts";
import {
  assertEmulatorMatchesId,
  listInstalledAvds,
  spawnEmulator,
  stopEmulator,
  waitForBoot,
} from "./emulator-process.mts";
import { getAvdCandidates } from "./emulator-selection.mts";
import { formatTestEmulatorId } from "./emulators.mts";
import {
  type UiTestOptions,
  androidDirectory,
  filterPrebuildGradleArgs,
  isDryRunGradleArgs,
  parseUiTestOptions,
  runGradleCommand,
} from "./gradle-command.mts";

const APP_PACKAGES_TO_CLEAN = ["com.zoonk.debug", "com.zoonk.debug.test"];
const COMMAND_TIMEOUT_MS = 10_000;
const SIGNAL_EXIT_BASE = 128;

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
  const cleanup = createEmulatorCleanup({ testId, toolchain });
  let bootSlot: Awaited<ReturnType<typeof claimEmulatorBootSlot>> | undefined;
  let turn: Awaited<ReturnType<typeof waitForTurn>> | undefined;

  try {
    bootSlot = await claimEmulatorBootSlot({
      adbPath: toolchain.adbPath,
      environment: toolchain.environment,
      signal: cleanup.signal,
    });

    turn = await waitForTurn();

    if (cleanup.signal.aborted) {
      return;
    }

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

    cleanInheritedPackages({
      adbPath: toolchain.adbPath,
      environment: toolchain.environment,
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
    cleanup.detach();
  }
}

async function runUiTests(options: UiTestOptions): Promise<void> {
  const toolchain = getAndroidToolchain();

  if (isDryRunGradleArgs(options.gradleArgs)) {
    const turn = await waitForTurn();

    try {
      await runConnectedTests({
        gradleArgs: options.gradleArgs,
        toolchain,
        turnEnvironment: turn?.environment,
      });
    } finally {
      turn?.release();
    }

    return;
  }

  const explicitSerial = toolchain.environment.ANDROID_SERIAL?.trim() || undefined;
  const installedAvds = explicitSerial ? [] : listInstalledAvds(toolchain);

  const selectedAvd = explicitSerial
    ? undefined
    : getAvdCandidates({ avdName: options.avdName, family: "phone", installedAvds })[0];

  process.stdout.write("Building debug and instrumented test APKs...\n");
  const buildTurn = await waitForTurn();
  const prebuildArgs = filterPrebuildGradleArgs(options.gradleArgs);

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
