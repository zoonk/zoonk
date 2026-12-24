import {
  captureException,
  captureMessage,
  httpIntegration,
  init,
  postgresIntegration,
} from "@sentry/nextjs";
import { registerFailureReporter } from "@zoonk/utils/logger";
import { getSentryPrivacyOptions, sendFailureReport, withSiteHost } from "@zoonk/utils/sentry";
import { skipPrismaTracing } from "./skip-prisma-tracing";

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
  { op: /^cache\.(?:get|put)$/u },
];

/**
 * Next's own request span is a trace's root, named by its route: Sentry's incoming request span
 * would sit above it, named only by its method. The `pg` driver times each statement, so Prisma's
 * spans for the same statements would only repeat them. The pool's connect spans, one per
 * statement, are left out too: a wait for a free connection then shows only as a slower span
 * around the statement, or as the error when the wait times out.
 */
export function startSentryServer({ manySites = false }: { manySites?: boolean } = {}) {
  const privacy = getSentryPrivacyOptions();

  init({
    ...privacy,
    beforeSend: (event, hint) => {
      const kept = privacy.beforeSend(event, hint);
      return manySites ? withSiteHost(kept) : kept;
    },
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    ignoreSpans: IGNORED_SPANS,
    integrations: (defaults) => [
      ...defaults.filter(({ name }) => name !== "Prisma"),
      // On Vercel the SDK flushes after every response, so per-request sessions and client reports
      // would each cost a request to Sentry. Errors and sampled traces still go.
      httpIntegration({ disableIncomingRequestSpans: true, sessions: false }),
      postgresIntegration({ ignoreConnectSpans: true }),
    ],
    sendClientReports: false,
    tracesSampleRate: 0.1,
  });

  skipPrismaTracing();

  registerFailureReporter((report) =>
    sendFailureReport({ captureException, captureMessage }, report),
  );
}
