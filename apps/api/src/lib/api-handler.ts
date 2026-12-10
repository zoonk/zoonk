import { isPlanConflictError } from "@zoonk/core/plans/plan-conflict";
import { isInputRangeError } from "@zoonk/core/plans/target-date-range";
import { reportFailure } from "@zoonk/utils/logger";
import { unstable_rethrow } from "next/navigation";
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

async function readParams(context: unknown): Promise<Record<string, unknown>> {
  if (typeof context !== "object" || context === null || !("params" in context)) {
    return {};
  }

  const params: unknown = await context.params;
  return typeof params === "object" && params !== null ? { ...params } : {};
}

function toSegmentNames(params: Record<string, unknown>): Map<string, string> {
  const names = new Map<string, string>();

  for (const [name, value] of Object.entries(params)) {
    const segment = Array.isArray(value) ? `[...${name}]` : `[${name}]`;

    for (const part of [value].flat()) {
      if (typeof part === "string") {
        names.set(part, segment);
        names.set(encodeURIComponent(part), segment);
      }
    }
  }

  return names;
}

/**
 * `GET /v1/goals/[goalId]`: the route's pattern, never the ids a request carried, so one failing
 * route opens one issue. A run id isn't a UUID, so each param's value is put back as its name.
 */
async function describeRoute(args: unknown[]): Promise<string | undefined> {
  const request = readRequest(args);

  if (!request) {
    return undefined;
  }

  const names = toSegmentNames(await readParams(args[1]));

  const segments = new URL(request.url).pathname
    .split("/")
    .map((segment) => names.get(segment) ?? segment);

  // A catch-all's parts each read as its name; the pattern names it once.
  const pattern = segments
    .filter((segment, index) => !segment.startsWith("[...") || segments[index - 1] !== segment)
    .join("/");

  return `${request.method} ${pattern}`;
}

async function answerFailure<TArguments extends unknown[]>(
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
    reportFailure("API request failed", { error, key: await describeRoute(args) });
    return quietServerError(errors.internal());
  }
}

/**
 * Reports what a route threw, and any 5xx it answered that isn't marked `quietServerError`, with the
 * error it was `serverErrorCausedBy`.
 */
export function withApiErrorBoundary<TArguments extends unknown[]>(
  handler: ProductRouteHandler<TArguments>,
) {
  return async (...args: TArguments): Promise<Response> => {
    const response = await answerFailure(handler, args);

    if (response.status >= httpStatus.internalError && !isQuietServerError(response)) {
      const route = await describeRoute(args);

      reportFailure("API request answered with a server error", {
        error: getServerErrorCause(response),
        key: route && [route, response.status].join(" "),
      });
    }

    return response;
  };
}
