import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sentryHandlers = vi.hoisted(() => ({ onerror: vi.fn(), onunhandledrejection: vi.fn() }));

const sdk = vi.hoisted(() => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  setUser: vi.fn(),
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

  it("waits for the page to load", async () => {
    const sentry = await loadModule();
    sentry.startSentryAfterPageLoad();
    await settle();

    expect(sdk.startSentry).not.toHaveBeenCalled();

    dispatch("load");
    await vi.waitFor(() => expect(sdk.startSentry).toHaveBeenCalledOnce());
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

  it("files a failure a learner was shown under its kind and screen, whatever the language, ids or codes in the address", async () => {
    const sentry = await loadModule();
    const id = "01a246dc-c478-71ec-b132-06dfe8b456ab";

    vi.stubGlobal("location", { pathname: `/pt/start/${id}` });
    sentry.reportShownFailure("a change that didn't save");

    vi.stubGlobal("location", { pathname: "/c/A1B2C3D4E5F6" });
    sentry.reportShownFailure("a change that didn't save");

    await vi.waitFor(() => expect(sdk.captureMessage).toHaveBeenCalledTimes(2));

    expect(sdk.captureMessage).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({
        fingerprint: ["shown-failure", "a change that didn't save", "start"],
        tags: { "failure.route": "/start" },
      }),
    );

    expect(sdk.captureMessage).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.objectContaining({
        fingerprint: ["shown-failure", "a change that didn't save", "c"],
        tags: { "failure.route": "/c" },
      }),
    );
  });

  it("names the account in a report held before Sentry started, and a new account in later ones", async () => {
    const sentry = await loadModule();

    sentry.setReportedUser("guest-1");
    sentry.reportError(new Error("before Sentry started"));
    await vi.waitFor(() => expect(sdk.captureException).toHaveBeenCalledOnce());

    expect(sdk.setUser).toHaveBeenCalledExactlyOnceWith({ id: "guest-1" });

    expect(sdk.setUser.mock.invocationCallOrder[0]).toBeLessThan(
      sdk.captureException.mock.invocationCallOrder[0] ?? 0,
    );

    sentry.setReportedUser("account-2");

    expect(sdk.setUser).toHaveBeenLastCalledWith({ id: "account-2" });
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
