import { closeSync } from "node:fs";
import path from "node:path";
import { openExclusiveLock, tryExclusiveLock } from "../../../scripts/dev/exclusive-lock.mts";
import {
  type CommandResult,
  applyCommandExit,
  runForegroundCommand,
} from "../../../scripts/dev/process.mts";
import { waitForTurn } from "../../../scripts/dev/queue.mts";
import { ensureApiClients } from "./api-client.mts";
import { appleDirectory, runCommand } from "./simulators.mts";
import { xcodebuildLocalArguments } from "./xcodebuild-args.mts";

const APP_SCHEME = "Zoonk";
const SIMULATOR_HOST_ARCH = process.arch === "arm64" ? "arm64" : "x86_64";
const appDerivedDataPath = path.join(appleDirectory, "DerivedData", "Simulator");

function getBuiltApp(scheme: string) {
  return path.join(
    appDerivedDataPath,
    "Build",
    "Products",
    "Debug-iphonesimulator",
    `${scheme}.app`,
  );
}

/**
 * xcodebuild fails when another build is using its folder, so the second one waits for the first. It
 * keeps its turn: the wait is one build at most, and the end of the line is often longer.
 */
function lockBuildFolder(derivedDataPath: string): number {
  const lockPath = `${derivedDataPath}.lock`;
  const lock = tryExclusiveLock(lockPath);

  if (lock !== undefined) {
    return lock;
  }

  process.stdout.write("Waiting for this checkout's other simulator build to finish...\n");
  return openExclusiveLock({ lockPath });
}

/** The one way to build for a simulator, so tests and the app you open reuse each other's build. */
export async function buildForSimulator({
  args,
  command,
  configuration,
  derivedDataPath,
  onBuilt,
}: {
  args: string[];
  command: string;
  configuration: string;
  derivedDataPath: string;
  onBuilt?: () => void;
}): Promise<CommandResult> {
  ensureApiClients();
  const turn = await waitForTurn();

  try {
    const lock = lockBuildFolder(derivedDataPath);

    try {
      const result = await runForegroundCommand({
        args: [
          ...args,
          ...xcodebuildLocalArguments({ configuration, derivedDataPath }),
          "-destination",
          "generic/platform=iOS Simulator",
          `ARCHS=${SIMULATOR_HOST_ARCH}`,
          "ONLY_ACTIVE_ARCH=YES",
        ],
        command,
        currentDirectory: appleDirectory,
        environment: { ...process.env, ZOONK_API_CLIENT_READY: "1", ...turn?.environment },
        // xcodebuild holds the lock too, so the folder stays locked if this script dies mid-build.
        stdio: ["inherit", "inherit", "inherit", lock],
      });

      if (result.code === 0) {
        onBuilt?.();
      }

      return result;
    } finally {
      closeSync(lock);
    }
  } finally {
    turn?.release();
  }
}

/**
 * Signed, which Xcode does on its own: an unsigned app can't use the Keychain to save sign-in.
 * `copyTo` is where to clone the app before a test build can change it.
 */
export function buildSimulatorApp({
  copyTo,
  scheme = APP_SCHEME,
}: { copyTo?: string; scheme?: string } = {}): Promise<CommandResult> {
  return buildForSimulator({
    args: [
      "-quiet",
      "-skipPackagePluginValidation",
      "-packageAuthorizationProvider",
      "netrc",
      "-project",
      path.join(appleDirectory, "Zoonk.xcodeproj"),
      "-scheme",
      scheme,
      "-configuration",
      "Debug",
      "-derivedDataPath",
      appDerivedDataPath,
      "build",
    ],
    command: "xcodebuild",
    configuration: "Debug",
    derivedDataPath: appDerivedDataPath,
    ...(copyTo
      ? {
          onBuilt: () =>
            runCommand({ arguments: ["-Rc", getBuiltApp(scheme), copyTo], command: "cp" }),
        }
      : {}),
  });
}

if (import.meta.main) {
  const scheme = process.env.APP_SCHEME ?? APP_SCHEME;
  const result = await buildSimulatorApp({ scheme });
  applyCommandExit(result);

  if (result.code === 0) {
    process.stdout.write(`${getBuiltApp(scheme)}\n`);
  }
}
