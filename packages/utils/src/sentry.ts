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

const ID_PATTERN = /[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/giu;

type ConsoleEvent = {
  exception?: { values?: { value?: string }[] };
  extra?: Record<string, unknown>;
  logger?: string;
  message?: string;
};

function withoutIds(text: string): string {
  return text.replaceAll(ID_PATTERN, ":id");
}

/**
 * An event from a logged error keeps its log line, never the values logged beside it, which can
 * name a learner or hold their words: a log without an Error is titled by its line alone. Ids in
 * the line become `:id`, so one failure is one issue. A logged Error keeps its own message, as an
 * uncaught one does.
 */
export function keepLoggedErrorsAnonymous<Event extends ConsoleEvent>(event: Event): Event {
  if (event.logger !== "console") {
    return event;
  }

  const { arguments: logged, ...extra } = event.extra ?? {};
  const first: unknown = Array.isArray(logged) ? logged.at(0) : undefined;
  const line = typeof first === "string" ? withoutIds(first) : "A logged error";
  const joined = event.message;

  return {
    ...event,
    exception: event.exception && {
      ...event.exception,
      values: event.exception.values?.map((value) => ({
        ...value,
        value: value.value === joined ? line : value.value && withoutIds(value.value),
      })),
    },
    extra: { ...extra, log: line },
    message: joined === undefined ? undefined : line,
  };
}
