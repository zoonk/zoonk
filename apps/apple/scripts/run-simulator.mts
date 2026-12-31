import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { assertDeviceUnclaimed } from "./device-claims.mts";
import { leaseSimulator, releaseLease } from "./leases.mts";
import { buildSimulatorApp } from "./simulator-build.mts";
import {
  type DeviceFamily,
  type Simulator,
  getNewestSimulators,
  listSimulators,
  readCommand,
  runCommand,
} from "./simulators.mts";

const APP_SCHEME = "Zoonk";

const SIMULATOR_APP_BUNDLE_IDENTIFIERS = ["com.apple.iphonesimulator", "com.apple.dt.Devices"];

function getDeviceFamily(value: string | undefined): DeviceFamily {
  if (value === "iphone" || value === "ipad") {
    return value;
  }

  throw new Error("Usage: run-simulator.mts <iphone|ipad>");
}

function getRuntimeName(runtimeIdentifier: string) {
  return runtimeIdentifier.split(".SimRuntime.").at(-1)?.replaceAll("-", " ") ?? runtimeIdentifier;
}

function waitUntilBooted(device: Simulator) {
  runCommand({ arguments: ["simctl", "bootstatus", device.udid, "-b"], command: "xcrun" });
}

async function buildApp(copyTo: string) {
  const result = await buildSimulatorApp({ copyTo });

  if (result.code !== 0 || result.signal) {
    throw new Error(
      `xcodebuild exited with ${result.signal ? `signal ${result.signal}` : `status ${result.code ?? 1}`}.`,
    );
  }
}

function getBundleIdentifier(appPath: string) {
  return readCommand({
    arguments: [
      "-extract",
      "CFBundleIdentifier",
      "raw",
      "-o",
      "-",
      path.join(appPath, "Info.plist"),
    ],
    command: "plutil",
  });
}

/** Xcode 27 replaced the Simulator app with DeviceHub. */
function showSimulator(device: Simulator) {
  const isOpen = SIMULATOR_APP_BUNDLE_IDENTIFIERS.some(
    (bundleIdentifier) =>
      spawnSync("open", ["-b", bundleIdentifier, "--args", "-CurrentDeviceUDID", device.udid], {
        stdio: "ignore",
      }).status === 0,
  );

  if (!isOpen) {
    throw new Error("Neither Simulator nor DeviceHub could be opened.");
  }
}

function installAndLaunchApp({ appPath, device }: { appPath: string; device: Simulator }) {
  const bundleIdentifier = getBundleIdentifier(appPath);

  assertDeviceUnclaimed(device.udid);
  runCommand({ arguments: ["simctl", "install", device.udid, appPath], command: "xcrun" });

  showSimulator(device);

  runCommand({
    arguments: ["simctl", "launch", "--terminate-running-process", device.udid, bundleIdentifier],
    command: "xcrun",
  });
}

async function openApp({ appPath, family }: { appPath: string; family: DeviceFamily }) {
  const { lease, turn } = await leaseSimulator({
    getCandidates: () => getNewestSimulators({ catalog: listSimulators(), family }),
    kind: "launch",
    label: `a free ${family} simulator`,
  });

  const { device } = lease;

  try {
    try {
      waitUntilBooted(device);
    } finally {
      turn?.release();
    }

    installAndLaunchApp({ appPath, device });
  } finally {
    releaseLease(lease);
  }

  process.stdout.write(`${APP_SCHEME} is running on ${device.name}.\n`);
}

/** Builds before leasing a simulator, then holds the lease until the app is launched. */
async function runSimulator(family: DeviceFamily) {
  const { runtimeIdentifier } = getNewestSimulators({ catalog: listSimulators(), family });

  process.stdout.write(
    `Building ${APP_SCHEME} for ${family} (${getRuntimeName(runtimeIdentifier)})...\n`,
  );

  const appPath = path.join(mkdtempSync(path.join(tmpdir(), "zoonk-app-")), `${APP_SCHEME}.app`);

  try {
    await buildApp(appPath);
    await openApp({ appPath, family });
  } finally {
    rmSync(path.dirname(appPath), { force: true, recursive: true });
  }
}

try {
  await runSimulator(getDeviceFamily(process.argv[2]));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
