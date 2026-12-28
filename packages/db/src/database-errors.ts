import { getErrorCode } from "./error-code";
import { TransactionTimeoutError } from "./transaction";

export function isUniqueConstraintError(error: unknown) {
  return getErrorCode(error) === "23505";
}

export function isForeignKeyError(error: unknown) {
  return getErrorCode(error) === "23503";
}

/** A value PostgreSQL can't store, such as a text with a null character: its data exceptions, class 22. */
export function isRefusedData(error: unknown): boolean {
  return getErrorCode(error)?.startsWith("22") ?? false;
}

/** A transaction that ran past its time limit, which wrote nothing. One that never started isn't it. */
export function isTransactionTimeoutError(error: unknown): boolean {
  return error instanceof TransactionTimeoutError;
}

/** A transaction conflict rolls back every write and may be retried from its beginning. */
export function isTransactionConflictError(error: unknown): boolean {
  const code = getErrorCode(error);
  return code === "40P01" || code === "40001";
}
