import {
  captureException,
  captureMessage,
  createStackParser,
  createTransport,
  getCurrentScope,
  getIsolationScope,
  linkedErrorsIntegration,
  requestDataIntegration,
  setCurrentClient,
} from "@sentry/core";
import { ServerRuntimeClient, nodeStackLineParser } from "@sentry/core/server";
import { afterEach, describe, expect, it } from "vitest";
import { getSentryPrivacyOptions, sendFailureReport } from "./sentry";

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

  it("sends a request's path, never its query or a referring page's", async () => {
    const { client, envelopes } = startRecordingClient();

    getIsolationScope().setSDKProcessingMetadata({
      normalizedRequest: {
        headers: { host: "zoonk.com", referer: `https://accounts.google.com/?user=${PRIVATE}` },
        method: "GET",
        query_string: `code=${PRIVATE}&state=${PRIVATE}&error_description=${PRIVATE}`,
        url: `https://zoonk.com/v1/auth/callback/google?code=${PRIVATE}&user=${PRIVATE}`,
      },
    });

    sendFailureReport(
      { captureException, captureMessage },
      { key: "invalid_code", operation: "Social sign-in failed" },
    );

    await client.flush();

    const sent = envelopes.join("\n");

    expect(envelopes).toHaveLength(1);
    expect(sent).not.toContain(PRIVATE);
    expect(sent).toContain("https://zoonk.com/v1/auth/callback/google");
  });
});
