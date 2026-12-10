import { type ErrorEvent, type EventHint, init } from "@sentry/nextjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { startSentry } from "./sentry-browser-sdk";

/** The SDK sends to Sentry's servers. */
vi.mock("@sentry/nextjs", () => ({
  httpClientIntegration: vi.fn(() => ({ name: "HttpClient" })),
  init: vi.fn(),
}));

function httpClientError({
  headers,
  method,
}: {
  headers: Record<string, string>;
  method: string;
}): ErrorEvent {
  return {
    contexts: { response: { headers, status_code: 429 } },
    exception: {
      values: [{ mechanism: { handled: false, type: "auto.http.client.fetch" }, type: "Error" }],
    },
    request: { method, url: "https://www.zoonk.com/start/goal?token=secret#step" },
    type: undefined,
  };
}

function send(event: ErrorEvent): ErrorEvent | null {
  startSentry();
  const beforeSend = vi.mocked(init).mock.calls[0]?.[0].beforeSend;

  if (!beforeSend) {
    throw new Error("startSentry set no beforeSend");
  }

  const hint: EventHint = {};
  return beforeSend(event, hint) as ErrorEvent | null;
}

describe("Sentry in the browser", () => {
  beforeEach(() => {
    vi.mocked(init).mockClear();
  });

  it("reports a write the firewall stopped, by its origin alone", () => {
    const event = httpClientError({
      headers: { "x-vercel-mitigated": "challenge" },
      method: "POST",
    });

    expect(send(event)).toMatchObject({
      contexts: event.contexts,
      exception: event.exception,
      request: { method: "POST", url: "https://www.zoonk.com" },
    });
  });

  it("keeps reporting thrown errors", () => {
    const event: ErrorEvent = {
      exception: { values: [{ type: "TypeError", value: "x is undefined" }] },
      type: undefined,
    };

    expect(send(event)).toStrictEqual(event);
  });

  it("leaves out the browser's tracing, which names events by the page's address", () => {
    startSentry();
    const integrations = vi.mocked(init).mock.calls[0]?.[0].integrations;
    const defaults = [{ name: "BrowserTracing" }, { name: "Dedupe" }];

    const kept = typeof integrations === "function" ? integrations(defaults) : integrations;

    expect(kept?.map(({ name }) => name)).toStrictEqual(["Dedupe", "HttpClient"]);
  });
});
