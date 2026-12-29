import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { findSimulatorAppCrashes } from "../../../scripts/dev/crash-reports.mts";
import {
  type CommandResult,
  applyCommandExit,
  runForegroundCommand,
} from "../../../scripts/dev/process.mts";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import { ensureApiClients } from "./api-client.mts";
import { assertDeviceUnclaimed, deviceClaims } from "./device-claims.mts";
import { type Lease, leaseSimulator, releaseLease } from "./leases.mts";
import {
  type Simulator,
  getNewestSimulators,
  getTestDestination,
  getTestSimulators,
  listSimulators,
} from "./simulators.mts";
import { printTestFailures } from "./test-failures.mts";
import { splitXcodebuildTestArgs, xcodebuildLocalArguments } from "./xcodebuild-args.mts";

const CLOSE_CRASH_ALERTS_SCRIPT = path.resolve(
  import.meta.dirname,
  "../../../scripts/dev/close-device-crash-alerts.mts",
);

const MAX_HOLD_SECONDS = 2_147_483;

const SIMULATOR_HOST_ARCH = process.arch === "arm64" ? "arm64" : "x86_64";

function cleanUpAfterAppCrashes({ device, reportsBefore }: Lease) {
  const crashes = findSimulatorAppCrashes({ reportsBefore, udid: device.udid });

  // Damaged simulator data can crash one of its iOS apps on every boot, each crash opening an alert.
  if (crashes.some(({ isSystemApp }) => isSystemApp)) {
    process.stdout.write(
      `One of iOS's own apps crashed on ${device.name}. Erasing it so the crash doesn't repeat on ` +
        `its next boot.\n`,
    );

    spawnSync("xcrun", ["simctl", "erase", device.udid], { stdio: "inherit" });
  }

  if (crashes.length > 0) {
    spawnSync(process.execPath, [CLOSE_CRASH_ALERTS_SCRIPT], { stdio: "inherit" });
  }
}

function reportFailedRunClaim({ device, result }: { device: Simulator; result: CommandResult }) {
  if (result.code === 0) {
    return;
  }

  try {
    const claim = deviceClaims().get(device.udid);

    if (claim) {
      process.stderr.write(
        `The test run failed while ${device.name} (${device.udid}) was claimed by ${claim}. ` +
          "Wait for that session to finish or choose a different TEST_DESTINATION before retrying.\n",
      );
    }
  } catch (error) {
    process.stderr.write(`Could not check for a competing simulator session: ${String(error)}\n`);
  }
}

async function buildForTesting({
  buildArgs,
  command,
  configuration,
  derivedDataPath,
  testProductsPath,
}: {
  buildArgs: string[];
  command: string;
  configuration: string;
  derivedDataPath: string;
  testProductsPath: string;
}): Promise<CommandResult> {
  ensureApiClients();
  const turn = await waitForTurn();

  try {
    const localArgs = xcodebuildLocalArguments({ configuration, derivedDataPath });
    mkdirSync(path.dirname(testProductsPath), { recursive: true });

    return await runForegroundCommand({
      args: [
        ...buildArgs,
        ...localArgs,
        "-destination",
        "generic/platform=iOS Simulator",
        `ARCHS=${SIMULATOR_HOST_ARCH}`,
        "ONLY_ACTIVE_ARCH=YES",
        "-testProductsPath",
        testProductsPath,
        "build-for-testing",
      ],
      command,
      currentDirectory: process.cwd(),
      environment: { ...process.env, ZOONK_API_CLIENT_READY: "1", ...turn?.environment },
      stdio: ["inherit", "inherit", "inherit"],
    });
  } finally {
    turn?.release();
  }
}

/** On a simulator that's still booting, XCTest can lose the app 30 seconds into the first test. */
function waitForUnclaimedDevice(udid: string) {
  assertDeviceUnclaimed(udid);
  spawnSync("xcrun", ["simctl", "bootstatus", udid], { stdio: "ignore" });
}

async function test({
  args,
  command,
  destination,
}: {
  args: string[];
  command: string;
  destination?: string;
}) {
  if (args.some((arg) => arg === "-destination" || arg.startsWith("-destination="))) {
    throw new Error("Use TEST_DESTINATION to select a simulator through the lease.");
  }

  const { buildArgs, configuration, derivedDataPath, hasResultBundlePath, testArgs } =
    splitXcodebuildTestArgs({ args });

  const runId = `${process.pid}-${randomUUID()}`;

  const testProductsPath = path.join(
    derivedDataPath,
    "Build",
    "TestProducts",
    `${runId}.xctestproducts`,
  );

  const defaultResultBundle = path.join(derivedDataPath, "Logs", "Test", `${runId}.xcresult`);

  const defaultResultBundleArgs = hasResultBundlePath
    ? []
    : ["-resultBundlePath", defaultResultBundle];

  try {
    // Phase 1: compile against the generic simulator SDK without leasing or booting any simulator.
    const buildResult = await buildForTesting({
      buildArgs,
      command,
      configuration,
      derivedDataPath,
      testProductsPath,
    });

    if (buildResult.code !== 0 || buildResult.signal) {
      applyCommandExit(buildResult);
      return;
    }

    // Phase 2: lease a slimmed simulator and execute the prebuilt test products.
    const { lease, turn } = await leaseSimulator({
      automatic: destination === undefined,
      getCandidates: destination ? () => getTestDestination(destination) : getTestSimulators,
      kind: "test",
      label: destination ?? "an iPhone test simulator",
    });

    process.stdout.write(`Testing on ${lease.device.name} (${lease.device.udid}).\n`);

    try {
      waitForUnclaimedDevice(lease.device.udid);

      if (!hasResultBundlePath) {
        mkdirSync(path.dirname(defaultResultBundle), { recursive: true });
      }

      const result = await runForegroundCommand({
        args: [
          // CI's log names each test as it starts, so a run that is cut off still shows where it was.
          ...testArgs.filter((arg) => !process.env.CI || arg !== "-quiet"),
          ...defaultResultBundleArgs,
          "-testProductsPath",
          testProductsPath,
          "-destination",
          `id=${lease.device.udid}`,
          "test-without-building",
        ],
        command,
        currentDirectory: process.cwd(),
        environment: { ...process.env, ZOONK_API_CLIENT_READY: "1", ...turn?.environment },
        // xcodebuild holds the lease too, so it stays taken while tests run even if this script dies.
        stdio: ["inherit", "inherit", "inherit", lease.descriptor],
      });

      applyCommandExit(result);

      if (result.code !== 0) {
        printTestFailures(defaultResultBundle);
      }

      reportFailedRunClaim({ device: lease.device, result });
    } finally {
      try {
        if (lease.shutDownAfter && !deviceClaims().has(lease.device.udid)) {
          spawnSync("xcrun", ["simctl", "shutdown", lease.device.udid], { stdio: "inherit" });
          cleanUpAfterAppCrashes(lease);
        }
      } finally {
        releaseLease(lease);
        turn?.release();
      }
    }
  } finally {
    rmSync(testProductsPath, { force: true, recursive: true });
  }
}

function getNamedIphone(named: string) {
  const iphones = getNewestSimulators({ catalog: listSimulators(), family: "iphone" }).devices;

  const matches = iphones.filter(({ name, udid }) => named === name || named === udid);

  if (matches.length === 0) {
    const names = iphones.map(({ name }) => name).join(", ");
    throw new Error(`${named} isn't one of Xcode's own iPhone simulators: ${names}.`);
  }

  return matches;
}

/** For a simulator someone drives by hand, such as in a walk. It stays booted once released. */
async function hold(named: string) {
  const seconds = Number(process.env.ZOONK_SIMULATOR_HOLD_SECONDS ?? 3600);

  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_HOLD_SECONDS) {
    throw new Error("ZOONK_SIMULATOR_HOLD_SECONDS must be between 0 and 2147483 seconds.");
  }

  const { lease, turn } = await leaseSimulator({
    getCandidates: () => ({ devices: getNamedIphone(named) }),
    kind: "hold",
    label: named,
  });

  turn?.release();

  process.stdout.write(
    `Holding ${lease.device.name} (${lease.device.udid}) for up to ${seconds}s.\n`,
  );

  try {
    await new Promise<void>((resolve) => {
      const signals = ["SIGHUP", "SIGINT", "SIGTERM"] as const;

      const timer = setTimeout(() => {
        process.stderr.write(`Hold on ${lease.device.name} expired after ${seconds}s.\n`);
        finish();
      }, seconds * 1000);

      function finish() {
        clearTimeout(timer);

        for (const signal of signals) {
          process.off(signal, finish);
        }

        resolve();
      }

      for (const signal of signals) {
        process.once(signal, finish);
      }
    });
  } finally {
    releaseLease(lease);
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const destination = args[0] === "--destination" ? args.splice(0, 2)[1] : undefined;
  const [command, ...commandArguments] = args;

  if (command === "--hold" && commandArguments[0]) {
    await hold(commandArguments[0]);
  } else if (command && command !== "--hold") {
    await test({ args: commandArguments, command, ...(destination ? { destination } : {}) });
  } else {
    throw new Error(
      "Usage: with-simulator.mts <xcodebuild command> | --hold <simulator name or udid>",
    );
  }
}
