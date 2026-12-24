import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { type SeededSchool } from "../../../packages/core/src/schools/seed/write-school";

const CORE = resolve(import.meta.dirname, "../../../packages/core");

const ARGUMENTS = [
  "exec",
  "tsx",
  "--conditions=react-server",
  "--import",
  "../../scripts/dev/register-core-imports.mts",
];

/** Runs one of core's own scripts, which take what they need as JSON and answer on their output. */
export async function runInCore(script: string, input: unknown): Promise<string> {
  const running = promisify(execFile)("pnpm", [...ARGUMENTS, `scripts/${script}`], { cwd: CORE });
  running.child.stdin?.end(JSON.stringify(input));
  const { stdout } = await running;
  return stdout.trim();
}

/** One invented school for one test, with the accounts named in it already made. */
export function makeSchool(
  school: Omit<SeededSchool, "confirmed" | "key" | "place" | "timeZone" | "year"> &
    Partial<SeededSchool>,
): Promise<string> {
  return runInCore("write-school.ts", {
    confirmed: true,
    key: uniqueTag(),
    place: "US-OR",
    timeZone: "America/Los_Angeles",
    year: 2026,
    ...school,
  });
}
