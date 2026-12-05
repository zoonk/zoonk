import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

/** Exit code the staff CLI uses when this machine has no login for the API. */
export const STAFF_NOT_LOGGED_IN = 3;

/**
 * Carries only how the CLI ended: its output can hold learners' recordings, and Node's own error
 * would keep that output and print it with the error.
 */
export class StaffCommandError extends Error {
  readonly status: number | null;

  constructor({ reason, status }: { reason: string; status: number | null }) {
    super(`The staff CLI failed (${reason}).`);
    this.name = "StaffCommandError";
    this.status = status;
  }
}

function failureReason({
  error,
  signal,
  status,
}: {
  error?: Error;
  signal: NodeJS.Signals | null;
  status: number | null;
}): string {
  if (error && "code" in error && typeof error.code === "string") {
    return error.code;
  }

  return status === null ? `signal ${signal ?? "unknown"}` : `exit status ${status}`;
}

/**
 * Runs a staff CLI command with this machine's `pnpm zoonk login` and returns its JSON. The answer
 * stays in this process's memory; the CLI's messages, such as how to log in, go to the terminal.
 */
export function runStaffCommand<Result>(args: string[]): Result {
  const { error, signal, status, stdout } = spawnSync(
    process.execPath,
    ["apps/cli/src/main.ts", ...args],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );

  if (error || status !== 0) {
    throw new StaffCommandError({ reason: failureReason({ error, signal, status }), status });
  }

  return JSON.parse(stdout) as Result;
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
