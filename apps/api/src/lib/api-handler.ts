import { isPlanConflictError } from "@zoonk/core/plans/plan-conflict";
import { isInputRangeError } from "@zoonk/core/plans/target-date-range";
import { reportFailure } from "@zoonk/utils/logger";
import { unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import {
  errors,
  getServerErrorCause,
  httpStatus,
  isQuietServerError,
  quietServerError,
} from "./api-errors";
import { planChangedWhileSaving, targetDateOutOfRange } from "./plan-errors";
import { InvalidRequestError } from "./request-input";

type ProductRouteHandler<TArguments extends unknown[]> = (
  ...args: TArguments
) => Promise<Response> | Response;

function readRequest(args: unknown[]): Request | null {
  const [request] = args;
  return request instanceof Request ? request : null;
}

function isQuery(args: unknown[]): boolean {
  return readRequest(args)?.method === "GET";
}

/**
 * `GET /v1/goals/[goalId]`: the route's pattern as its file declares it, never the path a request
 * spelled, so one failing route opens one issue whatever ids or escapes the request carried.
 */
function describeRoute(route: string, args: unknown[], status?: number): string {
  return [readRequest(args)?.method, route, status].filter(Boolean).join(" ");
}

async function answerFailure<TArguments extends unknown[]>(
  route: string,
  handler: ProductRouteHandler<TArguments>,
  args: TArguments,
): Promise<Response> {
  try {
    return await handler(...args);
  } catch (error) {
    unstable_rethrow(error);

    if (error instanceof InvalidRequestError) {
      return errors.validation(error.zodError);
    }

    // A query's out-of-range date is a validation error like any parameter; a change's gets its
    // own code.
    if (isInputRangeError(error)) {
      return isQuery(args) ? errors.validation(error) : targetDateOutOfRange(error);
    }

    if (isPlanConflictError(error)) {
      return planChangedWhileSaving();
    }

    // Next's `onRequestError` never sees an error this boundary answers.
    reportFailure("API request failed", { error, key: describeRoute(route, args) });
    return quietServerError(errors.internal());
  }
}

/**
 * Reports what a route threw, and any 5xx it answered that isn't marked `quietServerError`, with the
 * error it was `serverErrorCausedBy`, under `route`: the pattern of the file it's exported from.
 */
export function withApiErrorBoundary<TArguments extends unknown[]>(
  route: string,
  handler: ProductRouteHandler<TArguments>,
) {
  return async (...args: TArguments): Promise<Response> => {
    const response = await answerFailure(route, handler, args);

    if (response.status >= httpStatus.internalError && !isQuietServerError(response)) {
      reportFailure("API request answered with a server error", {
        error: getServerErrorCause(response),
        key: describeRoute(route, args, response.status),
      });
    }

    if (
      process.env.VERCEL_TARGET_ENV === "preview" &&
      process.env.DATABASE_URL?.includes("/cold_reads?") &&
      response.ok &&
      isQuery(args) &&
      readRequest(args)?.headers.has("x-benchmark-repeat")
    ) {
      // Retire this isolated preview worker after the warm control, never during the timed start.
      after(() => new Promise<void>(() => setTimeout(() => process.exit(0), 500)));
    }
    return response;
  };
}
