import { isProviderError, withoutPayload } from "./error";
import { type FailureReport } from "./logger";

const SENTRY_PII_FIELD_DENYLIST = ["forwarded", "-ip", "remote-", "via", "-user"];

/** A page's address can carry a sign-in callback's code and state in its query. */
const SENTRY_HEADER_DENYLIST = [...SENTRY_PII_FIELD_DENYLIST, "referer"];

/**
 * Sentry v11 collects more by default; this keeps identifying fields filtered and user details,
 * cookies, request bodies, URL queries, database values and AI/GraphQL content off.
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
      request: { deny: SENTRY_HEADER_DENYLIST },
      response: { deny: SENTRY_HEADER_DENYLIST },
    },
    stackFrameVariables: true,
    urlQueryParams: false,
    userInfo: false,
  };
}

type SentEvent = {
  exception?: { values?: { value?: string }[] };
  request?: { url?: string };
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
 * status, and any other reported failure by its operation and key, never by a message that can quote
 * the values it failed on.
 */
function getThrownValues(event: SentEvent, original: unknown) {
  const values = event.exception?.values ?? [];
  const thrown = values.at(-1);
  const title = getReportTitle(event.tags);
  const isProvider = original instanceof Error && isProviderError(original);

  if (!thrown || (values.length === 1 && !isProvider && !title)) {
    return event.exception;
  }

  const value = isProvider ? withoutPayload(original).message : (title ?? thrown.value);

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

/** A console call is a breadcrumb on every event, and what was logged beside it can name a learner. */
function dropConsoleBreadcrumb<Crumb extends { category?: string }>(crumb: Crumb): Crumb | null {
  return crumb.category === "console" ? null : crumb;
}

/** What every Sentry client of ours, server, edge or browser, keeps off the events it sends. */
export function getSentryPrivacyOptions() {
  return {
    beforeBreadcrumb: dropConsoleBreadcrumb,
    beforeSend: withoutLearnerData,
    dataCollection: getSentryDataCollection(),
  };
}

type CaptureContext = { fingerprint: string[]; level?: "error"; tags: Record<string, string> };

type FailureSender = {
  captureException: (error: unknown, context: CaptureContext) => unknown;
  captureMessage: (message: string, context: CaptureContext) => unknown;
};

/**
 * One issue per operation and key, whatever was thrown, so a newly failing action or route opens
 * its own and one failing from two places stays one, titled by both. A thrown Error goes with its
 * type and stack, never its message, which can quote the values it failed on.
 */
export function sendFailureReport(sentry: FailureSender, report: FailureReport): void {
  const { error, key, operation } = report;
  const scope = key ? [operation, key] : [operation];
  const fingerprint = ["failure", ...scope];

  const tags = {
    ...report.tags,
    "failure.operation": operation,
    ...(key && { "failure.key": key }),
  };

  if (error instanceof Error) {
    sentry.captureException(error, { fingerprint, tags });
    return;
  }

  sentry.captureMessage(scope.join(": "), { fingerprint, level: "error", tags });
}
