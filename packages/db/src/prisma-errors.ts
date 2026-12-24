const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";
const DEADLOCK = "40P01";
const SERIALIZATION_FAILURE = "40001";

/**
 * PostgreSQL's own code, which Prisma puts on the error of a query and of raw SQL alike. What only the
 * commit finds, such as a conflict or a deferred check, is the cause of the error Prisma throws.
 */
function hasSqlState(error: unknown, ...states: string[]): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  if ("sqlState" in error && typeof error.sqlState === "string") {
    return states.includes(error.sqlState);
  }

  return hasSqlState(error.cause, ...states);
}

export function isPrismaUniqueConstraintError(error: unknown): boolean {
  return hasSqlState(error, UNIQUE_VIOLATION);
}

export function isPrismaForeignKeyError(error: unknown): boolean {
  return hasSqlState(error, FOREIGN_KEY_VIOLATION);
}

/** A transaction that ran past its time limit, which wrote nothing. One that never started isn't it. */
export function isPrismaTransactionTimeoutError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "RUNTIME.TRANSACTION_TIMEOUT";
}

/** A transaction conflict rolls back every write and may be retried from its beginning. */
export function isPrismaTransactionConflictError(error: unknown): boolean {
  return hasSqlState(error, DEADLOCK, SERIALIZATION_FAILURE);
}
