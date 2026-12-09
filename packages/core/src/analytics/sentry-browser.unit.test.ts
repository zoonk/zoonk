import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sentryHandlers = vi.hoisted(() => ({ onerror: vi.fn(), onunhandledrejection: vi.fn() }));

const sdk = vi.hoisted(() => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
  startSentry: vi.fn(() => {
    Object.assign(globalThis, sentryHandlers);
  }),
}));

/** The SDK sends to Sentry's servers; these tests check what reaches it and when. */
vi.mock("./sentry-browser-sdk", () => sdk);

async function loadModule() {
  vi.resetModules();
  return import("./sentry-browser");
}

function dispatch(type: string, fields: Record<string, unknown> = {}) {
  const event = Object.assign(new Event(type), fields);
  globalThis.dispatchEvent(event);
  return event;
}

async function settle() {
  await new Promise((resolve) => {
    setTimeout(resolve, 10);
  });
}

describe("Sentry in the browser", () => {
  beforeEach(() => {
    const window = new EventTarget();
    vi.stubGlobal("addEventListener", window.addEventListener.bind(window));
    vi.stubGlobal("removeEventListener", window.removeEventListener.bind(window));
    vi.stubGlobal("dispatchEvent", window.dispatchEvent.bind(window));
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("onerror", null);
    vi.stubGlobal("onunhandledrejection", null);
    vi.stubGlobal("document", { readyState: "loading" });
    vi.stubGlobal("requestIdleCallback", (callback: () => void) => setTimeout(callback, 0));
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubEnv("NODE_ENV", "production");
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("waits for the page to load, and traces navigations only from then", async () => {
    const sentry = await loadModule();
    sentry.startSentryAfterPageLoad();

    sentry.reportRouterTransition("/plan", "push");
    await settle();

    expect(sdk.startSentry).not.toHaveBeenCalled();

    dispatch("load");
    await vi.waitFor(() => expect(sdk.startSentry).toHaveBeenCalledOnce());

    sentry.reportRouterTransition("/today", "push");

    expect(sdk.captureRouterTransitionStart).toHaveBeenCalledExactlyOnceWith("/today", "push");
  });

  it("hands what was thrown before then to Sentry's own handler as it was, once, where it was thrown", async () => {
    const sentry = await loadModule();
    sentry.startSentryAfterPageLoad();

    dispatch("error", {
      colno: 7,
      error: "boom",
      filename: "/app.js",
      lineno: 3,
      message: "Uncaught boom",
    });

    await vi.waitFor(() =>
      expect(sentryHandlers.onerror).toHaveBeenCalledExactlyOnceWith(
        "Uncaught boom",
        "/app.js",
        3,
        7,
        "boom",
      ),
    );

    dispatch("error", { error: new Error("Sentry's own handler hears this one") });
    dispatch("load");
    await settle();

    expect(sdk.startSentry).toHaveBeenCalledOnce();
    expect(sentryHandlers.onerror).toHaveBeenCalledOnce();
  });

  it("files a failure a learner was shown under its kind and screen, whatever the language or ids in the address", async () => {
    const sentry = await loadModule();
    const id = "01a246dc-c478-71ec-b132-06dfe8b456ab";

    vi.stubGlobal("location", { pathname: `/pt/start/${id}` });
    sentry.reportShownFailure("a change that didn't save");

    vi.stubGlobal("location", { pathname: "/start" });
    sentry.reportShownFailure("a change that didn't save");

    await vi.waitFor(() => expect(sdk.captureMessage).toHaveBeenCalledTimes(2));

    const fingerprint = ["shown-failure", "a change that didn't save", "start"];

    expect(sdk.captureMessage).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({ fingerprint, tags: { "failure.route": "/start/:id" } }),
    );

    expect(sdk.captureMessage).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.objectContaining({ fingerprint }),
    );
  });

  it("sends nothing while the learner is offline, when the failure is their connection", async () => {
    const sentry = await loadModule();

    vi.stubGlobal("location", { pathname: "/today" });
    vi.stubGlobal("navigator", { onLine: false });
    sentry.reportShownFailure("a change that didn't save");
    await settle();

    expect(sdk.startSentry).not.toHaveBeenCalled();
    expect(sdk.captureMessage).not.toHaveBeenCalled();
  });
});
