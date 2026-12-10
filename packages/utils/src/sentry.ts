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

/**
 * Node prints its own process warnings (deprecations, experimental flags) through `console.error`,
 * so the console capture would report every cold start's warning as an error. They aren't
 * failures, and the platform's runtime, not our code, raises most of them.
 */
export const IGNORED_SERVER_ERRORS = [/^\(node:\d+\) (?:\[\w+\] )?\w*Warning: /u];

/**
 * A log without an Error has no type, and its stack is marked synthetic. Sentry titles a synthetic
 * exception by its top frame (`<anonymous>`, inside the console capture) instead of its type and
 * line.
 */
const LOGGED_ERROR_TYPE = "console.error";

const ID_PATTERN = /[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/giu;

type Breadcrumb = { category?: string; data?: Record<string, unknown>; message?: string };

type ConsoleEvent = {
  breadcrumbs?: Breadcrumb[];
  exception?: {
    values?: { mechanism?: { synthetic?: boolean }; type?: string | null; value?: string }[];
  };
  extra?: Record<string, unknown>;
  logger?: string;
  message?: string;
};

function withoutIds(text: string): string {
  return text.replaceAll(ID_PATTERN, ":id");
}

function readLine(logged: unknown, fallback: string): string {
  const first: unknown = Array.isArray(logged) ? logged.at(0) : undefined;
  return typeof first === "string" ? withoutIds(first) : fallback;
}

/** Each console call is a breadcrumb on every event, so it keeps its line and drops its values. */
function withoutLoggedValues(crumb: Breadcrumb): Breadcrumb {
  if (crumb.category !== "console") {
    return crumb;
  }

  const { arguments: logged, ...data } = crumb.data ?? {};
  return { ...crumb, data, message: readLine(logged, "A log") };
}

/**
 * What was logged reaches Sentry as its line, never the values logged beside it, which can name a
 * learner or hold their words: a log without an Error is titled by its line alone, and console
 * breadcrumbs keep only theirs. Ids in a line become `:id`, so one failure is one issue. A logged
 * Error keeps its own message, as an uncaught one does.
 */
export function keepLoggedErrorsAnonymous<Event extends ConsoleEvent>(event: Event): Event {
  const breadcrumbs = event.breadcrumbs?.map(withoutLoggedValues);

  if (event.logger !== "console") {
    return breadcrumbs ? { ...event, breadcrumbs } : event;
  }

  const { arguments: logged, ...extra } = event.extra ?? {};
  const line = readLine(logged, "A logged error");
  const joined = event.message;

  return {
    ...event,
    ...(breadcrumbs && { breadcrumbs }),
    exception: event.exception && {
      ...event.exception,
      values: event.exception.values?.map((value) => ({
        ...value,
        ...(value.mechanism && { mechanism: { ...value.mechanism, synthetic: false } }),
        type: value.type ?? LOGGED_ERROR_TYPE,
        value: value.value === joined ? line : value.value && withoutIds(value.value),
      })),
    },
    extra: { ...extra, log: line },
    message: joined === undefined ? undefined : line,
  };
}
