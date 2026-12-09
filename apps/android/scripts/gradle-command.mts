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
