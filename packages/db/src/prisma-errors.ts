import { Prisma } from "./generated/prisma/client";

/** Raw queries in the pg adapter carry PostgreSQL's own error code inside P2010. */
function getRawQueryCode(error: Prisma.PrismaClientKnownRequestError): unknown {
  const adapterError = error.meta?.driverAdapterError;

  if (error.code !== "P2010" || !(adapterError instanceof Error)) {
    return null;
  }

  const cause = adapterError.cause;

  return typeof cause === "object" && cause !== null && "originalCode" in cause
    ? cause.originalCode
    : null;
}

function hasErrorCode(error: unknown, { postgres, prisma }: { postgres: string; prisma: string }) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === prisma || getRawQueryCode(error) === postgres)
  );
}

export function isPrismaUniqueConstraintError(error: unknown) {
  return hasErrorCode(error, { postgres: "23505", prisma: "P2002" });
}

export function isPrismaForeignKeyError(error: unknown) {
  return hasErrorCode(error, { postgres: "23503", prisma: "P2003" });
}

/** A transaction that ran past its time limit, which wrote nothing. One that never started isn't it. */
export function isPrismaTransactionTimeoutError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2028" &&
    error.message.includes("expired transaction")
  );
}

/** A transaction conflict rolls back every write and may be retried from its beginning. */
export function isPrismaTransactionConflictError(error: unknown): boolean {
  return (
    hasErrorCode(error, { postgres: "40P01", prisma: "P2034" }) ||
    hasErrorCode(error, { postgres: "40001", prisma: "P2034" })
  );
}
