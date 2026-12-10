import { type ErrorEvent, type EventHint, httpClientIntegration, init } from "@sentry/nextjs";
import { getSentryPrivacyOptions } from "@zoonk/utils/sentry";

export { captureException, captureMessage, captureRouterTransitionStart } from "@sentry/nextjs";

const READ_METHODS = new Set(["GET", "HEAD"]);
const FIREWALL_DENY_STATUS = 403;
const FIREWALL_CHALLENGE_STATUS = 429;

function isHttpClientError(event: ErrorEvent): boolean {
  return (
    event.exception?.values?.some((value) =>
      value.mechanism?.type.startsWith("auto.http.client"),
    ) ?? false
  );
}

/**
 * Vercel's firewall can stop a learner's write before the app runs, leaving only the screen's
 * "didn't go through". A stopped read needs no report: Next then loads the whole page, where the
 * browser passes the challenge.
 */
function isFirewallStoppedWrite(event: ErrorEvent): boolean {
  const method = event.request?.method ?? "GET";
  const headers = event.contexts?.response?.headers ?? {};

  return !READ_METHODS.has(method) && "x-vercel-mitigated" in headers;
}

/** Sentry's HTTP client events carry the raw URL, skipping `urlQueryParams` filtering. */
function withoutQuery(event: ErrorEvent): ErrorEvent {
  const url = event.request?.url;
  return url ? { ...event, request: { ...event.request, url: url.split(/[?#]/u)[0] } } : event;
}

function keepFirewallStoppedWrites(event: ErrorEvent): ErrorEvent | null {
  if (!isHttpClientError(event)) {
    return event;
  }

  return isFirewallStoppedWrite(event) ? withoutQuery(event) : null;
}

export function startSentry() {
  const privacy = getSentryPrivacyOptions();

  init({
    ...privacy,
    beforeSend: (event: ErrorEvent, hint: EventHint) => {
      const kept = keepFirewallStoppedWrites(event);
      return kept && privacy.beforeSend(kept, hint);
    },
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    integrations: [
      httpClientIntegration({
        failedRequestStatusCodes: [FIREWALL_DENY_STATUS, FIREWALL_CHALLENGE_STATUS],
      }),
    ],
    tracesSampleRate: 0.1,
  });
}
