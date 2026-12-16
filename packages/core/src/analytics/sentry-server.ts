import { captureException, captureMessage, httpIntegration, init } from "@sentry/nextjs";
import { registerFailureReporter } from "@zoonk/utils/logger";
import { getSentryPrivacyOptions, sendFailureReport } from "@zoonk/utils/sentry";

/**
 * Steps that take a millisecond or so on every request, such as Next's module lookups, a "use
 * cache" read during a prerender and Better Auth's plugin hooks. They are most of what a trace
 * sends and none of what it explains. Matched by the name a span starts with.
 */
const IGNORED_SPANS = [
  /^prepare route module$/u,
  /^build component tree$/u,
  /^resolve segment modules$/u,
  /^hook (?:before|after) /u,
  /^step\.(?:hydrate|dehydrate)$/u,
  /^prisma:client:(?:compile|operation|serialize)$/u,
  { op: /^cache\.(?:get|put)$/u },
];

/**
 * Next's own request span is a trace's root, named by its route: Sentry's incoming request span
 * would sit above it, named only by its method. Prisma times each statement and its first
 * connection. The `pg` driver's spans would repeat the statements, and Sentry gets them by
 * rewriting modules as they load: hooks on every module a fresh server resolves and loads, and a
 * hash of every file, so that injection stays off.
 */
export function startSentryServer() {
  init({
    ...getSentryPrivacyOptions(),
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    enableRuntimeChannelInjection: false,
    ignoreSpans: IGNORED_SPANS,
    integrations: (defaults) => [
      ...defaults,
      // On Vercel the SDK flushes after every response, so per-request sessions and client reports
      // would each cost a request to Sentry. Errors and sampled traces still go.
      httpIntegration({ disableIncomingRequestSpans: true, sessions: false }),
    ],
    sendClientReports: false,
    tracesSampleRate: 0.1,
  });

  registerFailureReporter((report) =>
    sendFailureReport({ captureException, captureMessage }, report),
  );
}
