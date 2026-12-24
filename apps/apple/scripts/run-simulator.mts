import { spawnSync } from "node:child_process";
import path from "node:path";
import { runForegroundCommand } from "../../../scripts/dev/process.mts";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import { ensureApiClients } from "./api-client.mts";
import { assertDeviceUnclaimed } from "./device-claims.mts";
import { leaseSimulator, releaseLease } from "./leases.mts";
import {
  type DeviceFamily,
  type Simulator,
  appleDirectory,
  getNewestSimulators,
  listSimulators,
  readCommand,
  runCommand,
} from "./simulators.mts";
import { xcodebuildLocalArguments } from "./xcodebuild-args.mts";

const APP_SCHEME = "Zoonk";

const SIMULATOR_APP_BUNDLE_IDENTIFIERS = ["com.apple.iphonesimulator", "com.apple.dt.Devices"];

const SIMULATOR_HOST_ARCH = process.arch === "arm64" ? "arm64" : "x86_64";

const derivedDataPath = path.join(appleDirectory, "DerivedData", "Simulator");
const projectPath = path.join(appleDirectory, `${APP_SCHEME}.xcodeproj`);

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

/** Signed so it carries its entitlements: an unsigned build can't use the Keychain to save sign-in. */
async function buildApp() {
  ensureApiClients();
  const turn = await waitForTurn();

  try {
    const result = await runForegroundCommand({
      args: [
        "-quiet",
        "-skipPackagePluginValidation",
        "-packageAuthorizationProvider",
        "netrc",
        "-project",
        projectPath,
        "-scheme",
        APP_SCHEME,
        "-configuration",
        "Debug",
        "-destination",
        "generic/platform=iOS Simulator",
        `ARCHS=${SIMULATOR_HOST_ARCH}`,
        "ONLY_ACTIVE_ARCH=YES",
        "-derivedDataPath",
        derivedDataPath,
        ...xcodebuildLocalArguments({ configuration: "Debug", derivedDataPath }),
        "build",
      ],
      command: "xcodebuild",
      currentDirectory: appleDirectory,
      environment: { ...process.env, ZOONK_API_CLIENT_READY: "1", ...turn?.environment },
      stdio: ["inherit", "inherit", "inherit"],
    });

    if (result.code !== 0 || result.signal) {
      throw new Error(
        `xcodebuild exited with ${result.signal ? `signal ${result.signal}` : `status ${result.code ?? 1}`}.`,
      );
    }
  } finally {
    turn?.release();
  }
}

function getAppPath() {
  return path.join(
    derivedDataPath,
    "Build",
    "Products",
    "Debug-iphonesimulator",
    `${APP_SCHEME}.app`,
  );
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

/** Builds before leasing a simulator, then holds the lease until the app is launched. */
async function runSimulator(family: DeviceFamily) {
  const { runtimeIdentifier } = getNewestSimulators({ catalog: listSimulators(), family });

  process.stdout.write(
    `Building ${APP_SCHEME} for ${family} (${getRuntimeName(runtimeIdentifier)})...\n`,
  );

  await buildApp();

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

    installAndLaunchApp({ appPath: getAppPath(), device });
  } finally {
    releaseLease(lease);
  }

  process.stdout.write(`${APP_SCHEME} is running on ${device.name}.\n`);
}

try {
  await runSimulator(getDeviceFamily(process.argv[2]));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
