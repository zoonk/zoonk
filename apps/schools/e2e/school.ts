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
  "scripts/write-school.ts",
];

/** One invented school for one test, with the accounts named in it already made. */
export async function makeSchool(
  school: Omit<SeededSchool, "confirmed" | "key" | "place" | "timeZone" | "year"> &
    Partial<SeededSchool>,
): Promise<string> {
  const writing = promisify(execFile)("pnpm", ARGUMENTS, { cwd: CORE });

  writing.child.stdin?.end(
    JSON.stringify({
      confirmed: true,
      key: uniqueTag(),
      place: "US-OR",
      timeZone: "America/Los_Angeles",
      year: 2026,
      ...school,
    }),
  );

  const { stdout } = await writing;
  return stdout.trim();
}
