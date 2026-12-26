import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";

const ROOT = resolve(import.meta.dirname, "../../..");

const ARGUMENTS = [
  "exec",
  "tsx",
  "--conditions=react-server",
  "--import",
  "../../scripts/dev/register-core-imports.mts",
];

/** Runs one of core's own scripts, which take what they need as JSON and answer on their output. */
export async function runInCore(script: string, input: unknown, checkout = ROOT): Promise<string> {
  const running = promisify(execFile)("pnpm", [...ARGUMENTS, `scripts/${script}`], {
    cwd: resolve(checkout, "packages/core"),
  });

  running.child.stdin?.end(JSON.stringify(input));
  const { stdout } = await running;
  return stdout.trim();
}
