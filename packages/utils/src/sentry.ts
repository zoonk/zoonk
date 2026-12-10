import { type FailureReport } from "./logger";

const SENTRY_PII_FIELD_DENYLIST = ["forwarded", "-ip", "remote-", "via", "-user"];

/**
 * Sentry v11 collects more by default; this keeps identifying fields filtered and user details,
 * request bodies, database values and AI/GraphQL content off.
 */
export function getSentryDataCollection() {
  return {
    cookies: { deny: SENTRY_PII_FIELD_DENYLIST },
    databaseQueryData: false,
    frameContextLines: 7,
    genAI: { inputs: false, outputs: false },
    graphQL: { document: false, variables: false },
    httpBodies: [],
    httpHeaders: {
      request: { deny: SENTRY_PII_FIELD_DENYLIST },
      response: { deny: SENTRY_PII_FIELD_DENYLIST },
    },
    stackFrameVariables: true,
    urlQueryParams: { deny: SENTRY_PII_FIELD_DENYLIST },
    userInfo: false,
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

/** A console call is a breadcrumb on every event, and what was logged beside it can name a learner. */
export function dropConsoleBreadcrumb<Crumb extends { category?: string }>(
  crumb: Crumb,
): Crumb | null {
  return crumb.category === "console" ? null : crumb;
}
