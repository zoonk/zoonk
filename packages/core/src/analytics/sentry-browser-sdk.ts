import { type ErrorEvent, type EventHint, httpClientIntegration, init } from "@sentry/nextjs";
import { getSentryPrivacyOptions, withSiteHost } from "@zoonk/utils/sentry";

export { captureException, captureMessage } from "@sentry/nextjs";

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

function keepFirewallStoppedWrites(event: ErrorEvent): ErrorEvent | null {
  if (!isHttpClientError(event)) {
    return event;
  }

  return isFirewallStoppedWrite(event) ? event : null;
}

/**
 * Nothing reads the browser's traces, and while on, its tracing names every event by the page's
 * address, codes included, even with no trace sent.
 */
function withoutTracing<Item extends { name: string }>(defaults: Item[]): Item[] {
  return defaults.filter(({ name }) => name !== "BrowserTracing");
}

export function startSentry() {
  const privacy = getSentryPrivacyOptions();

  init({
    ...privacy,
    beforeSend: (event: ErrorEvent, hint: EventHint) => {
      const kept = keepFirewallStoppedWrites(event);
      return kept && withSiteHost(privacy.beforeSend(kept, hint));
    },
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    integrations: (defaults) => [
      ...withoutTracing(defaults),
      httpClientIntegration({
        failedRequestStatusCodes: [FIREWALL_DENY_STATUS, FIREWALL_CHALLENGE_STATUS],
      }),
    ],
  });
}
