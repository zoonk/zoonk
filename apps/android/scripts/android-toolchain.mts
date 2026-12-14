import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { platform } from "node:os";
import path from "node:path";
import { getAdbPath, getAndroidSdkDirectory, getEmulatorPath } from "./emulators.mts";
import { androidDirectory } from "./gradle-command.mts";

export type AndroidToolchain = {
  adbPath: string;
  emulatorPath: string;
  environment: NodeJS.ProcessEnv;
  gradleWrapperPath: string;
};

type CommandOptions = {
  arguments: readonly string[];
  command: string;
  environment: NodeJS.ProcessEnv;
  timeoutMs?: number;
  workingDirectory: string;
};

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

export function readCommand(options: CommandOptions): string {
  const result = executeCommand(options);

  if (result.error || result.status !== 0) {
    throw getCommandError({ options, result });
  }

  return result.stdout.trim();
}

export function tryReadCommand(options: CommandOptions): string | undefined {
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
