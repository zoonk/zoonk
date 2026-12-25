import { DrizzleQueryError } from "drizzle-orm";

/** PostgreSQL's code for what went wrong, from Drizzle's wrapper or the driver's own error. */
export function getErrorCode(error: unknown): string | undefined {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;

  return cause instanceof Error && "code" in cause && typeof cause.code === "string"
    ? cause.code
    : undefined;
}
