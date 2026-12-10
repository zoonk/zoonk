import { createWriteStream } from "node:fs";
import { once } from "node:events";
import { join, resolve } from "node:path";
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

export const pnpm = getPnpmCommand(process.env);

export function shortSha(sha: string): string {
  return sha.slice(0, 10);
}

/** Runs `pnpm <args>` in a checkout with its output appended to `log`; returns its exit code. */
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
