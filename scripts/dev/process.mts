import { type StdioOptions, spawn } from "node:child_process";

const INTERRUPT_EXIT_CODE = 130;
const TERMINATION_EXIT_CODE = 143;

export type CommandResult = { code: number | null; signal: NodeJS.Signals | null };
export type ExecutableCommand = { args: string[]; command: string };

/** Through the current Node runtime, so Windows `.cmd` shims aren't needed inside pnpm scripts. */
export function getPnpmCommand(environment: NodeJS.ProcessEnv): ExecutableCommand {
  const pnpmExecutable = environment.npm_execpath;

  if (!pnpmExecutable) {
    return { args: [], command: "pnpm" };
  }

  if (/\.[cm]?js$/iu.test(pnpmExecutable)) {
    return { args: [pnpmExecutable], command: process.execPath };
  }

  return { args: [], command: pnpmExecutable };
}

/**
 * `pnpm -w <script>` runs from the root, so the command `script` was given goes back to the folder
 * it was typed in. The variables that say so stay out of its environment: a step inside it that
 * runs `script` again would take them for its own launch.
 */
export function getTypedLaunch(script: string): {
  currentDirectory: string;
  environment: NodeJS.ProcessEnv;
} {
  const { INIT_CWD: typedIn, npm_lifecycle_event: event, ...environment } = process.env;
  return { currentDirectory: event === script && typedIn ? typedIn : process.cwd(), environment };
}

/**
 * What every local server runs with: it stops once any of `launcherPids` exits
 * (`stop-with-launcher.mts`) and answers a rewritten page's fetch as Vercel does
 * (`rewritten-query.mts`).
 */
export function getLocalServerEnvironment({
  environment,
  launcherPids,
}: {
  environment: NodeJS.ProcessEnv;
  launcherPids: number[];
}): { NODE_OPTIONS: string; ZOONK_DEV_LAUNCHER_PIDS: string } {
  const preloads = [
    `--import=${import.meta.resolve("./stop-with-launcher.mts")}`,
    `--import=${import.meta.resolve("./rewritten-query.mts")}`,
  ];

  return {
    NODE_OPTIONS: [environment.NODE_OPTIONS, ...preloads].filter(Boolean).join(" "),
    ZOONK_DEV_LAUNCHER_PIDS: launcherPids.join(","),
  };
}

export function runForegroundCommand({
  args,
  command,
  currentDirectory,
  environment,
  onStart,
  stdio = "inherit",
}: {
  args: string[];
  command: string;
  currentDirectory: string;
  environment: NodeJS.ProcessEnv;
  onStart?: (pid: number) => void;
  stdio?: StdioOptions;
}): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: currentDirectory, env: environment, stdio });

    if (child.pid !== undefined) {
      onStart?.(child.pid);
    }

    function forwardSignal(signal: NodeJS.Signals): void {
      if (child.exitCode === null && !child.killed) {
        child.kill(signal);
      }
    }

    function forwardInterrupt(): void {
      forwardSignal("SIGINT");
    }

    function forwardTermination(): void {
      forwardSignal("SIGTERM");
    }

    function removeSignalHandlers(): void {
      process.off("SIGINT", forwardInterrupt);
      process.off("SIGTERM", forwardTermination);
    }

    process.on("SIGINT", forwardInterrupt);
    process.on("SIGTERM", forwardTermination);

    child.on("error", (error) => {
      removeSignalHandlers();
      reject(error);
    });

    child.on("exit", (code, signal) => {
      removeSignalHandlers();
      resolve({ code, signal });
    });
  });
}

export function applyCommandExit({ code, signal }: CommandResult): void {
  if (signal) {
    process.exitCode = signal === "SIGINT" ? INTERRUPT_EXIT_CODE : TERMINATION_EXIT_CODE;
    return;
  }

  process.exitCode = code ?? 1;
}
