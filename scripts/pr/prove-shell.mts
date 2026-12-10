import { execFile } from "node:child_process";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { getPnpmCommand, runForegroundCommand } from "../dev/process.mts";

export const REPOSITORY = resolve(import.meta.dirname, "../..");
export const OUT = join(REPOSITORY, "tmp/pr-media");
export const PROOF = join(OUT, "proof");

/** Exit codes: 1 the difference isn't there, 2 a side couldn't run, 3 no verdict to trust. */
export class ProveError extends Error {
  readonly exit: number;

  constructor(exit: number, message: string) {
    super(message);
    this.exit = exit;
    this.name = "ProveError";
  }
}

const pnpm = getPnpmCommand(process.env);

const run = promisify(execFile);

/** A whole diff of the app and packages, binary files included, can run to many megabytes. */
const MAX_GIT_OUTPUT = 268_435_456;

export async function git(repository: string, args: string[]): Promise<string> {
  const { stdout } = await run("git", args, {
    cwd: repository,
    encoding: "utf8",
    maxBuffer: MAX_GIT_OUTPUT,
  });

  return stdout.trim();
}

/** Whether `commit` holds `ancestor`. */
export async function commitIncludes({
  ancestor,
  commit,
  repository,
}: {
  ancestor: string;
  commit: string;
  repository: string;
}): Promise<boolean> {
  return git(repository, ["merge-base", "--is-ancestor", ancestor, commit]).then(
    () => true,
    () => false,
  );
}

export function shortSha(sha: string): string {
  return sha.slice(0, 10);
}

export async function runLogged({
  args,
  checkout,
  cwd = ".",
  environment,
  log,
}: {
  args: string[];
  checkout: string;
  cwd?: string;
  environment: NodeJS.ProcessEnv;
  log: string;
}): Promise<number> {
  const stream = createWriteStream(log, { flags: "a" });
  await once(stream, "open");
  stream.write(`\n$ pnpm ${args.join(" ")}  (in ${join(checkout, cwd)})\n`);

  const result = await runForegroundCommand({
    args: [...pnpm.args, ...args],
    command: pnpm.command,
    currentDirectory: join(checkout, cwd),
    environment,
    stdio: ["ignore", stream, stream],
  });

  stream.end();
  return result.signal ? 1 : (result.code ?? 1);
}
