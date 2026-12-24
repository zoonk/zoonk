import { isProviderError, withoutPayload } from "./error";
import { type FailureReport, reportFailure } from "./logger";

/**
 * Headers can carry credentials, such as a cache bypass secret, and a referring page's query. The
 * browser's firewall check reads `x-vercel-mitigated` off a failed request's response.
 */
const SENTRY_REQUEST_HEADERS = ["content-type", "host", "user-agent"];
const SENTRY_RESPONSE_HEADERS = ["content-type", "x-vercel-mitigated"];

/**
 * Sentry v11 collects more by default; this keeps user details, cookies, most headers, request
 * bodies, URL queries, a stack frame's local values, database values and AI/GraphQL content off.
 */
function getSentryDataCollection() {
  return {
    cookies: false,
    databaseQueryData: false,
    frameContextLines: 7,
    genAI: { inputs: false, outputs: false },
    graphQL: { document: false, variables: false },
    httpBodies: [],
    httpHeaders: {
      request: { allow: SENTRY_REQUEST_HEADERS },
      response: { allow: SENTRY_RESPONSE_HEADERS },
    },
    stackFrameVariables: false,
    urlQueryParams: false,
    userInfo: false,
  };
}

type SentEvent = {
  exception?: { values?: { value?: string }[] };
  request?: { headers?: Record<string, string>; url?: string };
  tags?: Record<string, unknown>;
};

/** `sendFailureReport`'s title, read back from the tags it set, so a thrown error is titled the same. */
function getReportTitle(tags: SentEvent["tags"]): string | undefined {
  const operation = tags?.["failure.operation"];
  const key = tags?.["failure.key"];

  if (typeof operation !== "string") {
    return undefined;
  }

  return typeof key === "string" ? `${operation}: ${key}` : operation;
}

/** A path can name a learner, such as a username being checked; the issue's key names the route. */
function getRequestOrigin(url: string): string | undefined {
  return URL.canParse(url) ? new URL(url).origin : undefined;
}

/**
 * An event keeps only the error that was thrown: Sentry would add its `cause` chain, which can carry
 * a provider's answer, as linked errors. An AI SDK or provider error is titled by its kind, model and
 * status, a refused query by PostgreSQL's code, and any other reported failure by its operation and key,
 * never by a message that can quote the values it failed on.
 */
function getThrownValues(event: SentEvent, original: unknown) {
  const values = event.exception?.values ?? [];
  const thrown = values.at(-1);
  const title = getReportTitle(event.tags);
  const isProvider = original instanceof Error && isProviderError(original);
  const isQuery = isQueryError(original);

  if (!thrown || (values.length === 1 && !isProvider && !isQuery && !title)) {
    return event.exception;
  }

  const message = isQuery ? `Failed query ${getErrorCode(original) ?? ""}`.trim() : thrown.value;
  const value = isProvider ? withoutPayload(original).message : (title ?? message);

  return { ...event.exception, values: [{ ...thrown, value }] };
}

function withoutLearnerData<Event extends SentEvent>(
  event: Event,
  hint: { originalException?: unknown },
): Event {
  const url = event.request?.url;

  return {
    ...event,
    exception: getThrownValues(event, hint.originalException),
    ...(url && { request: { ...event.request, url: getRequestOrigin(url) } }),
  };
}

/**
 * Attributes that can hold a learner's value or a credential: a request's address (`http.route`
 * names its route without values) and a failed span's thrown message.
 */
const SPAN_PRIVATE_ATTRIBUTES = new Set([
  "http.fragment",
  "http.query",
  "http.target",
  "http.url",
  "sentry.status.message",
  "url.fragment",
  "url.full",
  "url.path",
  "url.query",
]);

const URL_PATTERN = /https?:\/\/\S+/gu;

function toOrigins(text: string): string {
  return text.replaceAll(URL_PATTERN, (url) => getRequestOrigin(url) ?? "");
}

/**
 * A provider's path can carry a credential, such as a Google Play purchase token, and a failed
 * workflow step's status the text it failed on.
 */
function withoutPrivateSpanData<Span extends { attributes: Record<string, unknown>; name: string }>(
  span: Span,
): Span {
  const attributes = Object.entries(span.attributes)
    .filter(([key]) => !SPAN_PRIVATE_ATTRIBUTES.has(key))
    .map(([key, value]): [string, unknown] => [
      key,
      typeof value === "string" ? toOrigins(value) : value,
    ]);

  return { ...span, attributes: Object.fromEntries(attributes), name: toOrigins(span.name) };
}

/**
 * What every Sentry client of ours, server, edge or browser, keeps off what it sends. Breadcrumbs
 * are off: a console line, a clicked button's label and a request's address can each name a learner
 * or carry a credential, and every report says what failed on its own.
 */
export function getSentryPrivacyOptions() {
  return {
    beforeSend: withoutLearnerData,
    beforeSendSpan: withoutPrivateSpanData,
    dataCollection: getSentryDataCollection(),
    maxBreadcrumbs: 0,
  };
}

/**
 * For an app that serves many companies: which one's address the request that failed was for, or the
 * page a browser had open.
 */
export function withSiteHost<Event extends SentEvent>(event: Event): Event {
  const { headers, url } = event.request ?? {};
  const host = headers?.host ?? (url && URL.canParse(url) ? new URL(url).host : undefined);
  return host ? { ...event, tags: { ...event.tags, "site.host": host } } : event;
}

type CaptureContext = { fingerprint: string[]; level?: "error"; tags: Record<string, string> };

type FailureSender = {
  captureException: (error: unknown, context: CaptureContext) => unknown;
  captureMessage: (message: string, context: CaptureContext) => unknown;
};

const ERROR_CODE = /^[A-Z][A-Z0-9_]+$/u;
/** pg's fixed words for a full pool and for a server that never answered. */
const CONNECTION_TIMEOUTS = new Set([
  "Connection terminated due to connection timeout",
  "timeout exceeded when trying to connect",
]);

const SQL_STATE = /^[0-9A-Z]{5}$/u;

/** Drizzle's error for a query the database refused. Its message quotes the query's values. */
function isQueryError(error: unknown): error is Error {
  return error instanceof Error && error.name === "DrizzleQueryError";
}

/** A library's fixed code, such as Node's `ECONNRESET` or PostgreSQL's `23505`, never a value. */
function getErrorCode(error: unknown): string | undefined {
  const source = isQueryError(error) ? error.cause : error;
  const code: unknown = source instanceof Error && Reflect.get(source, "code");

  return typeof code === "string" && (ERROR_CODE.test(code) || SQL_STATE.test(code))
    ? code
    : undefined;
}

/**
 * Tells work that never got a database connection, which has no code, from a transaction that ran past
 * its limit.
 */
function getDatabaseTimeout(error: unknown): "start" | "run" | undefined {
  if (!(error instanceof Error)) {
    return undefined;
  }

  if (error.name === "TransactionTimeoutError") {
    return "run";
  }

  const source = isQueryError(error) && error.cause instanceof Error ? error.cause : error;
  return CONNECTION_TIMEOUTS.has(source.message) ? "start" : undefined;
}

/**
 * One issue per operation and key, whatever was thrown, so a newly failing action or route opens
 * its own and one failing from two places stays one, titled by both. A thrown Error goes with its
 * type and stack, never its message, which can quote the values it failed on.
 */
export function sendFailureReport(sentry: FailureSender, report: FailureReport): void {
  const { error, key, operation } = report;
  const scope = key ? [operation, key] : [operation];
  const fingerprint = ["failure", ...scope];
  const code = getErrorCode(error);
  const databaseTimeout = getDatabaseTimeout(error);

  const tags = {
    ...report.tags,
    ...(code && { "error.code": code }),
    ...(databaseTimeout && { "error.transaction_timeout": databaseTimeout }),
    "failure.operation": operation,
    ...(key && { "failure.key": key }),
  };

  if (error instanceof Error) {
    sentry.captureException(error, { fingerprint, tags });
    return;
  }

  sentry.captureMessage(scope.join(": "), { fingerprint, level: "error", tags });
}

/** Next's route pattern, such as `/[lang]/c/[code]`: a file in the app, never a request's values. */
function describeRequestRoute(method: string, routePath: string): string {
  return `${method} ${routePath}`;
}

/**
 * Next's `onRequestError`: one issue per method and route pattern, titled by them, so the request's
 * own path and what was thrown stay out of the title.
 */
export function reportRequestError(
  error: unknown,
  request: { method: string },
  context: { routePath: string },
): void {
  reportFailure("Request failed", {
    error,
    key: describeRequestRoute(request.method, context.routePath),
  });
}
