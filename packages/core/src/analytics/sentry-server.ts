import {
  captureException,
  captureMessage,
  httpIntegration,
  init,
  startInactiveSpan,
} from "@sentry/nextjs";
import { type QueryTimer, registerQueryTimer } from "@zoonk/db/query-timer";
import { registerFailureReporter } from "@zoonk/utils/logger";
import { getSentryPrivacyOptions, sendFailureReport, withSiteHost } from "@zoonk/utils/sentry";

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

const SPAN_FAILED = 2;

/** Sentry groups queries by name: the verb and the first table, such as `select "goals"`. */
function nameQuery(sql: string) {
  const verb = /\w+/u.exec(sql)?.[0] ?? "query";
  const table = /\b(?:from|into|update)\s+(?<table>"\w+")/iu.exec(sql)?.groups?.table;
  return { name: table ? `${verb} ${table}` : verb, verb };
}

const timeQuery: QueryTimer = (sql) => {
  const { name, verb } = nameQuery(sql);

  const span = startInactiveSpan({
    attributes: {
      "db.operation.name": verb,
      "db.query.summary": name,
      "db.query.text": sql,
      "db.system.name": "postgresql",
      "sentry.origin": "auto.db.postgres",
    },
    name,
    onlyIfParent: true,
    op: "db",
  });

  return (error) => {
    if (error) {
      span.setStatus({ code: SPAN_FAILED, message: "internal_error" });
    }

    span.end();
  };
};

/**
 * Next's own request span is a trace's root, named by its route: Sentry's incoming request span
 * would sit above it, named only by its method. Our database pool times each statement, so Sentry's
 * own hook stays off: every new server would install it, and it then handles each file the server
 * loads. `next.config.ts` leaves its code out too.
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

  registerQueryTimer(timeQuery);

  registerFailureReporter((report) =>
    sendFailureReport({ captureException, captureMessage }, report),
  );
}
