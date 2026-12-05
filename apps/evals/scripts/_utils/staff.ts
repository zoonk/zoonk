import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

/** Exit code the staff CLI uses when this machine has no login for the API. */
export const STAFF_NOT_LOGGED_IN = 3;

/**
 * Runs a staff CLI command with this machine's `pnpm zoonk login` and returns its JSON. The answer
 * stays in this process's memory; the CLI's messages, such as how to log in, go to the terminal.
 */
export function runStaffCommand<Result>(args: string[]): Result {
  const output = execFileSync(process.execPath, ["apps/cli/src/main.ts", ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  });

  return JSON.parse(output) as Result;
}

export function staffList<Row>(
  model: string,
  {
    fields,
    limit,
    offset = 0,
    order = "id:asc",
    where,
  }: { fields: string; limit: number; offset?: number; order?: string; where: string[] },
): { hasMore: boolean; records: Row[] } {
  return runStaffCommand([
    "staff",
    "list",
    model,
    "--fields",
    fields,
    "--limit",
    String(limit),
    "--offset",
    String(offset),
    "--order",
    order,
    ...where.flatMap((filter) => ["--where", filter]),
  ]);
}

export function wholeNumber(value: string, max: number, option: string): number {
  const number = Number(value);

  if (!Number.isSafeInteger(number) || number < 1 || number > max) {
    throw new Error(`--${option} must be an integer from 1 to ${max}.`);
  }

  return number;
}

export function isoDate(value: string): string {
  return new Date(value).toISOString();
}
