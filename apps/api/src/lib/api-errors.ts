import { httpStatus as sharedHttpStatus } from "@zoonk/utils/http-status";
import { NextResponse } from "next/server";
import { type z } from "zod";

export const httpStatus = {
  ...sharedHttpStatus,
  preconditionRequired: 428,
  seeOther: 303,
} as const;

const quietServerErrors = new WeakSet<Response>();

/**
 * `withApiErrorBoundary` reports every 5xx a route answers except these: one sent on purpose, such
 * as calls paused, or one whose failure was already reported where it happened.
 */
export function quietServerError<T extends Response>(response: T): T {
  quietServerErrors.add(response);
  return response;
}

export function isQuietServerError(response: Response): boolean {
  return quietServerErrors.has(response);
}

const serverErrorCauses = new WeakMap<Response, Error>();

/** A 5xx answered for a failure the route caught: the boundary reports it with this error's stack. */
export function serverErrorCausedBy<T extends Response>(response: T, error?: Error): T {
  if (error) {
    serverErrorCauses.set(response, error);
  }

  return response;
}

export function getServerErrorCause(response: Response): Error | undefined {
  return serverErrorCauses.get(response);
}

function errorResponse(code: string, message: string, status: number, details?: unknown) {
  return NextResponse.json({ error: { code, details, message } }, { status });
}

export function createErrorResponse({
  code,
  details,
  message,
  status,
}: {
  code: string;
  details?: unknown;
  message: string;
  status: number;
}) {
  return errorResponse(code, message, status, details);
}

export function slowDownError({
  details,
  message,
  retryAfterSeconds,
}: {
  details: unknown;
  message: string;
  retryAfterSeconds: number;
}) {
  const response = createErrorResponse({
    code: "SLOW_DOWN",
    details,
    message,
    status: httpStatus.tooManyRequests,
  });

  response.headers.set("Retry-After", String(retryAfterSeconds));
  return response;
}

export function materialUnavailableError(sourceIds?: readonly string[]) {
  return createErrorResponse({
    code: "MATERIAL_UNAVAILABLE",
    details: sourceIds && { sourceIds },
    message: "Material in sourceIds names none of the learner's uploads",
    status: httpStatus.unprocessableEntity,
  });
}

/** Answers a caught error's own response; one without a response goes on to the route's error boundary. */
export function respondOrThrow(error: Error, response: Response | null) {
  if (response) {
    return response;
  }

  throw error;
}

/** Another learner's resource reads as missing too. */
export function accessError(status: "notFound" | "unauthorized", notFoundMessage?: string) {
  return status === "unauthorized" ? errors.unauthorized() : errors.notFound(notFoundMessage);
}

export const errors = {
  badRequest: (msg = "Invalid request") => errorResponse("BAD_REQUEST", msg, httpStatus.badRequest),
  conflict: (msg = "Resource already exists") =>
    errorResponse("CONFLICT", msg, httpStatus.conflict),
  forbidden: (msg = "Access denied") => errorResponse("FORBIDDEN", msg, httpStatus.forbidden),
  internal: (msg = "Internal server error") =>
    errorResponse("INTERNAL_ERROR", msg, httpStatus.internalError),
  notFound: (msg = "Resource not found") => errorResponse("NOT_FOUND", msg, httpStatus.notFound),
  serviceUnavailable: (msg = "Service temporarily unavailable") =>
    errorResponse("SERVICE_UNAVAILABLE", msg, httpStatus.serviceUnavailable),
  unauthorized: (msg = "Authentication required") =>
    errorResponse("UNAUTHORIZED", msg, httpStatus.unauthorized),
  unprocessableEntity: (msg = "Request could not be applied") =>
    errorResponse("UNPROCESSABLE_ENTITY", msg, httpStatus.unprocessableEntity),
  validation: (zodError: z.ZodError) => {
    const details = zodError.issues.map((issue) => ({ message: issue.message, path: issue.path }));
    return errorResponse("VALIDATION_ERROR", "Invalid request", httpStatus.badRequest, details);
  },
} as const;
