import {
  addBreadcrumb,
  captureException,
  captureMessage,
  createStackParser,
  createTransport,
  getCurrentScope,
  getIsolationScope,
  linkedErrorsIntegration,
  requestDataIntegration,
  setCurrentClient,
  startSpan,
} from "@sentry/core";
import { ServerRuntimeClient, nodeStackLineParser } from "@sentry/core/server";
import { afterEach, describe, expect, it } from "vitest";
import { recordFailureReports } from "./_test-utils/failure-reports";
import {
  getSentryPrivacyOptions,
  reportRequestError,
  sendFailureReport,
  withSiteHost,
} from "./sentry";

type Sent = { context: { fingerprint: string[] }; kind: string; title: string };

function recordReports(reports: Parameters<typeof sendFailureReport>[1][]): Sent[] {
  const sent: Sent[] = [];

  const sentry = {
    captureException: (error: unknown, context: Sent["context"]) =>
      sent.push({ context, kind: "exception", title: String(error) }),
    captureMessage: (title: string, context: Sent["context"]) =>
      sent.push({ context, kind: "message", title }),
  };

  reports.forEach((report) => sendFailureReport(sentry, report));
  return sent;
}

function thrownHere() {
  return new Error("timeout");
}

function thrownThere() {
  return new TypeError("fetch failed");
}

describe(sendFailureReport, () => {
  it("opens one issue per operation and key, so a newly failing action gets its own", () => {
    const sent = recordReports([
      { key: "renameGoal", operation: "Refused what its screen sent" },
      { key: "renameGoal", operation: "Refused what its screen sent" },
      { key: "saveAnswer", operation: "Refused what its screen sent" },
    ]);

    const fingerprints = sent.map(({ context }) => context.fingerprint.join("|"));

    expect(fingerprints[0]).toBe(fingerprints[1]);
    expect(fingerprints[2]).not.toBe(fingerprints[0]);

    expect(sent.map(({ title }) => title)).toStrictEqual([
      "Refused what its screen sent: renameGoal",
      "Refused what its screen sent: renameGoal",
      "Refused what its screen sent: saveAnswer",
    ]);
  });

  it("keeps one operation and key one issue, whatever was thrown and from wherever", () => {
    const sent = recordReports([
      { error: thrownHere(), key: "lessonStart", operation: "Failed to respond" },
      { error: thrownThere(), key: "lessonStart", operation: "Failed to respond" },
      { key: "lessonStart", operation: "Failed to respond" },
    ]);

    expect(sent.map(({ kind }) => kind)).toStrictEqual(["exception", "exception", "message"]);

    expect(new Set(sent.map(({ context }) => context.fingerprint.join("|")))).toStrictEqual(
      new Set(["failure|Failed to respond|lessonStart"]),
    );
  });
});

const PRIVATE = "learner-private-7c1e";
const DSN = "https://public@sentry.invalid/1";

/** A Sentry client set up as ours are, whose transport keeps each envelope it would send. */
function startRecordingClient(): { client: ServerRuntimeClient; envelopes: string[] } {
  const envelopes: string[] = [];

  const client = new ServerRuntimeClient({
    ...getSentryPrivacyOptions(),
    dsn: DSN,
    integrations: [linkedErrorsIntegration(), requestDataIntegration()],
    stackParser: createStackParser(nodeStackLineParser()),
    tracesSampleRate: 1,
    transport: (options) =>
      createTransport(options, async ({ body }) => {
        envelopes.push(typeof body === "string" ? body : new TextDecoder().decode(body));
        return { statusCode: 200 };
      }),
  });

  setCurrentClient(client);
  client.init();
  return { client, envelopes };
}

function providerError(): Error {
  return Object.assign(new Error(`Invalid output: ${PRIVATE}`), {
    cause: new Error(`Type validation failed: ${PRIVATE}`),
    name: "AI_NoObjectGeneratedError",
    requestBodyValues: { prompt: PRIVATE },
    response: { body: PRIVATE, modelId: "google/gemini-3-flash" },
    responseBody: PRIVATE,
    statusCode: 422,
    text: PRIVATE,
  });
}

describe(getSentryPrivacyOptions, () => {
  afterEach(() => {
    getCurrentScope().setClient(undefined);
    getIsolationScope().setSDKProcessingMetadata({ normalizedRequest: undefined });
  });

  it("sends a provider's error as its kind, model and status, and no cause, whichever way it's reported", async () => {
    const { client, envelopes } = startRecordingClient();
    const ownError = new Error("Reading an upload failed", { cause: providerError() });

    sendFailureReport(
      { captureException, captureMessage },
      { error: providerError(), key: "readUpload", operation: "Reading an upload failed" },
    );

    captureException(ownError);
    await client.flush();

    const sent = envelopes.join("\n");

    expect(envelopes).toHaveLength(2);
    expect(sent).not.toContain(PRIVATE);
    expect(sent).toContain("AI_NoObjectGeneratedError from google/gemini-3-flash (status 422)");
    expect(sent).toContain("Reading an upload failed");
    expect(sent).toContain("sentry.test.ts");
  });

  it("sends a refused query by the database's code, never the values its message quotes", async () => {
    const { client, envelopes } = startRecordingClient();

    // Drizzle's own error, whose message lists the query's values.
    const refused = Object.assign(
      new Error(`Failed query: insert into "goals"\nparams: ${PRIVATE}`),
      {
        cause: Object.assign(new Error(`Key (title)=(${PRIVATE}) already exists`), {
          code: "23505",
        }),
        name: "DrizzleQueryError",
      },
    );

    captureException(refused);
    await client.flush();

    const sent = envelopes.join("\n");

    expect(sent).not.toContain(PRIVATE);
    expect(sent).toContain("Failed query 23505");
  });

  it("sends a request's origin, never its path, query, cookies or a referring page", async () => {
    const { client, envelopes } = startRecordingClient();

    getIsolationScope().setSDKProcessingMetadata({
      normalizedRequest: {
        cookies: { ph_distinct_id: PRIVATE, tz: PRIVATE },
        headers: {
          cookie: `tz=${PRIVATE}`,
          host: "zoonk.com",
          referer: `https://accounts.google.com/?user=${PRIVATE}`,
          "x-vercel-protection-bypass": PRIVATE,
        },
        method: "GET",
        query_string: `code=${PRIVATE}&state=${PRIVATE}&error_description=${PRIVATE}`,
        url: `https://zoonk.com/v1/usernames/%6D${PRIVATE}/availability?code=${PRIVATE}`,
      },
    });

    sendFailureReport(
      { captureException, captureMessage },
      { key: "GET /v1/usernames/[username]/availability", operation: "API request failed" },
    );

    await client.flush();

    const sent = envelopes.join("\n");

    expect(envelopes).toHaveLength(1);
    expect(sent).not.toContain(PRIVATE);
    expect(sent).not.toContain("%6D");
    expect(sent).toContain("https://zoonk.com");
  });

  it("titles a thrown error by its operation and key, keeping its type and stack", async () => {
    const { client, envelopes } = startRecordingClient();

    sendFailureReport(
      { captureException, captureMessage },
      {
        error: new TypeError(`Invalid value: ${PRIVATE}`),
        key: "GET /v1/usernames/[username]/availability",
        operation: "API request failed",
      },
    );

    await client.flush();

    const sent = envelopes.join("\n");

    expect(sent).not.toContain(PRIVATE);
    expect(sent).toContain("API request failed: GET /v1/usernames/[username]/availability");
    expect(sent).toContain("TypeError");
    expect(sent).toContain("sentry.test.ts");
  });

  it("sends no breadcrumb, so what was logged or clicked before a failure stays out of it", async () => {
    const { client, envelopes } = startRecordingClient();

    addBreadcrumb({ category: "ui.click", message: `button[aria-label="Remove ${PRIVATE}.pdf"]` });
    addBreadcrumb({ category: "console", message: PRIVATE });

    sendFailureReport(
      { captureException, captureMessage },
      { key: "saveAnswer", operation: "Refused what its screen sent" },
    );

    await client.flush();

    expect(envelopes).toHaveLength(1);
    expect(envelopes.join("\n")).not.toContain(PRIVATE);
  });

  it("sends a span's request by its origin, never the path a credential can sit in", async () => {
    const { client, envelopes } = startRecordingClient();
    const url = `https://androidpublisher.googleapis.com/purchases/subscriptions/tokens/${PRIVATE}`;

    startSpan({ name: "POST /v1/subscriptions/google-play", op: "http.server" }, () =>
      startSpan(
        {
          attributes: {
            "http.request.method": "GET",
            "url.full": url,
            "url.path": `/tokens/${PRIVATE}`,
          },
          name: `GET ${url}`,
          op: "http.client",
        },
        () => null,
      ),
    );

    startSpan({ name: "POST /.well-known/workflow/v1/step", op: "http.server" }, () =>
      startSpan({ name: "step.execute", op: "function" }, (span) => {
        span.setStatus({ code: 2, message: `Invalid output: ${PRIVATE}` });
      }),
    );

    await client.flush();

    const sent = envelopes.join("\n");

    expect(envelopes.length).toBeGreaterThan(0);
    expect(sent).not.toContain(PRIVATE);
    expect(sent).toContain("GET https://androidpublisher.googleapis.com");
  });
});

describe(withSiteHost, () => {
  it("names the company's site a failed request was for, and nothing without one", () => {
    const event = { request: { headers: { host: "learn.cedar.example" } }, tags: { kept: "yes" } };

    expect(withSiteHost(event).tags).toStrictEqual({
      kept: "yes",
      "site.host": "learn.cedar.example",
    });

    expect(withSiteHost({ tags: { kept: "yes" } }).tags).toStrictEqual({ kept: "yes" });
  });
});

describe(reportRequestError, () => {
  it("reports a request's failure under its method and route pattern, never its path", () => {
    const reports = recordFailureReports();
    const error = new Error(`Invalid value: ${PRIVATE}`);

    reportRequestError(error, { method: "GET" }, { routePath: "/[lang]/c/[code]" });

    expect(reports).toStrictEqual([
      expect.objectContaining({ error, key: "GET /[lang]/c/[code]", operation: "Request failed" }),
    ]);
  });
});
