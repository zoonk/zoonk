import { isProviderError, withoutPayload } from "./error";
import { type FailureReport } from "./logger";

const SENTRY_PII_FIELD_DENYLIST = ["forwarded", "-ip", "remote-", "via", "-user"];

/** A page's address can carry a sign-in callback's code and state in its query. */
const SENTRY_HEADER_DENYLIST = [...SENTRY_PII_FIELD_DENYLIST, "referer"];

/**
 * Sentry v11 collects more by default; this keeps identifying fields filtered and user details,
 * request bodies, URL queries, database values and AI/GraphQL content off.
 */
function getSentryDataCollection() {
  return {
    cookies: { deny: SENTRY_PII_FIELD_DENYLIST },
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

type ExceptionEvent = { exception?: { values?: { value?: string }[] } };

/**
 * An event keeps only the error that was thrown: Sentry would add its `cause` chain, which can carry
 * a provider's answer, as linked errors. An AI SDK or provider error is sent as its kind, model and
 * status, never its message.
 */
export function withoutErrorPayloads<Event extends ExceptionEvent>(
  event: Event,
  hint: { originalException?: unknown },
): Event {
  const values = event.exception?.values ?? [];
  const thrown = values.at(-1);
  const original = hint.originalException;
  const isProvider = original instanceof Error && isProviderError(original);

  if (!thrown || (values.length === 1 && !isProvider)) {
    return event;
  }

  const value = isProvider ? withoutPayload(original).message : thrown.value;

  return { ...event, exception: { ...event.exception, values: [{ ...thrown, value }] } };
}

/** A console call is a breadcrumb on every event, and what was logged beside it can name a learner. */
export function dropConsoleBreadcrumb<Crumb extends { category?: string }>(
  crumb: Crumb,
): Crumb | null {
  return crumb.category === "console" ? null : crumb;
}

/** What every Sentry client of ours, server, edge or browser, keeps off the events it sends. */
export function getSentryPrivacyOptions() {
  return {
    beforeBreadcrumb: dropConsoleBreadcrumb,
    beforeSend: withoutErrorPayloads,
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
 * its own and one failing from two places stays one. A thrown Error goes with its stack; anything
 * else is titled by its operation and key, never by the values logged with it.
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
