import { platform } from "node:os";
import path from "node:path";
import { type CommandResult, runForegroundCommand } from "../../../scripts/dev/process.mts";

const DEFAULT_MAX_WORKERS = 4;

export const androidDirectory = path.resolve(import.meta.dirname, "..");

function quoteWindowsArgument(argument: string): string {
  if (!/[\s"&|<>^()]/u.test(argument)) {
    return argument;
  }

  return `"${argument.replaceAll('"', String.raw`\"`)}"`;
}

export function buildGradleCommand({
  args,
  command,
  environment = process.env,
  osPlatform = platform(),
}: {
  args: readonly string[];
  command: string;
  environment?: Record<string, string | undefined>;
  osPlatform?: NodeJS.Platform;
}): { args: string[]; command: string } {
  const workerArgs =
    environment.CI ||
    args.some(
      (arg) =>
        arg === "--max-workers" ||
        arg.startsWith("--max-workers=") ||
        arg.startsWith("-Dorg.gradle.workers.max="),
    )
      ? []
      : [`--max-workers=${DEFAULT_MAX_WORKERS}`];

  const finalArgs = [...workerArgs, ...args];

  if (osPlatform === "win32" && /\.(?:bat|cmd)$/iu.test(command)) {
    const commandLine = [
      quoteWindowsArgument(command),
      ...finalArgs.map((arg) => quoteWindowsArgument(arg)),
    ].join(" ");

    return { args: ["/d", "/s", "/c", commandLine], command: environment.ComSpec ?? "cmd.exe" };
  }

  return { args: finalArgs, command };
}

const TEST_ONLY_GRADLE_FLAGS = new Set(["--fail-fast", "--rerun", "--tests"]);
const TEST_RUNNER_ARG_PREFIX = "-Pandroid.testInstrumentationRunnerArguments";

export type UiTestOptions = { avdName: string | undefined; gradleArgs: string[] };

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

export function getConsoleArgs(gradleArgs: readonly string[]): string[] {
  return gradleArgs.some((arg) => arg.startsWith("--console")) ? [] : ["--console=plain"];
}

export function isDryRunGradleArgs(gradleArgs: readonly string[]): boolean {
  return gradleArgs.some((arg) => arg === "--dry-run" || arg === "-m");
}

export function filterPrebuildGradleArgs(gradleArgs: readonly string[]): string[] {
  const filtered: string[] = [];

  for (let index = 0; index < gradleArgs.length; index += 1) {
    const arg = gradleArgs[index];

    if (!arg) {
      index += 0;
    } else if (arg === "--tests") {
      index += 1;
    } else if (
      !TEST_ONLY_GRADLE_FLAGS.has(arg) &&
      !arg.startsWith("--tests=") &&
      !arg.startsWith(TEST_RUNNER_ARG_PREFIX)
    ) {
      filtered.push(arg);
    }
  }

  return filtered;
}

export function runGradleCommand({
  args,
  environment,
  gradleWrapperPath,
}: {
  args: readonly string[];
  environment: NodeJS.ProcessEnv;
  gradleWrapperPath: string;
}): Promise<CommandResult> {
  const invocation = buildGradleCommand({ args, command: gradleWrapperPath, environment });

  return runForegroundCommand({
    args: invocation.args,
    command: invocation.command,
    currentDirectory: androidDirectory,
    environment,
    stdio: "inherit",
  });
}
