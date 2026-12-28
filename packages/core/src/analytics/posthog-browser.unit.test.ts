import { beforeEach, describe, expect, it, vi } from "vitest";
import { type PRIVATE_TEXT_MASKING } from "./mask-private-text";

const client = vi.hoisted(() => ({
  has_opted_out_capturing: vi.fn(() => false),
  init: vi.fn<(token: string, options: typeof PRIVATE_TEXT_MASKING) => void>(),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
  startSessionRecording: vi.fn(),
  stopSessionRecording: vi.fn(),
}));

vi.mock("posthog-js", () => ({ default: client }));

async function loadModule() {
  vi.resetModules();
  return import("./posthog-browser");
}

/** Settles the pending microtasks, so a promise that would resolve has. */
async function settled<T>(promise: Promise<T>): Promise<T | "pending"> {
  return Promise.race([
    promise,
    new Promise<"pending">((resolve) => {
      setTimeout(resolve, 20, "pending");
    }),
  ]);
}

type Listener = (event: { isTrusted: boolean }) => void;
const listeners = new Map<string, Listener[]>();

function dispatch(type: string, isTrusted = true) {
  listeners.get(type)?.forEach((listener) => listener({ isTrusted }));
}

async function startMasking() {
  const posthog = await loadModule();
  const start = posthog.startPostHog();

  dispatch("keydown");
  await start;

  const [, options] = client.init.mock.calls[0] ?? [];
  return { maskEvent: options?.before_send, replay: options?.session_recording };
}

describe("PostHog in the browser", () => {
  beforeEach(() => {
    listeners.clear();

    vi.stubGlobal("addEventListener", (type: string, listener: Listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    });

    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://posthog.test");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "project-token");
    vi.stubGlobal("document", { readyState: "complete" });
    vi.stubGlobal("requestIdleCallback", (callback: () => void) => setTimeout(callback, 0));
  });

  it("drops the events a decline held, and never loads", async () => {
    const posthog = await loadModule();
    const held = posthog.loadPostHog();

    await posthog.stopPostHog();

    await expect(held).resolves.toBeNull();
    expect(client.init).not.toHaveBeenCalled();
  });

  it("opts out once turned off, and back in without an event when turned on again", async () => {
    const posthog = await loadModule();
    const start = posthog.startPostHog();

    dispatch("keydown");
    await start;
    await posthog.stopPostHog();

    expect(client.stopSessionRecording).toHaveBeenCalledWith();
    expect(client.opt_out_capturing).toHaveBeenCalledOnce();
    await expect(posthog.loadPostHog()).resolves.toBeNull();

    client.has_opted_out_capturing.mockReturnValueOnce(true);
    await posthog.startPostHog();

    expect(client.opt_in_capturing).toHaveBeenCalledExactlyOnceWith({ captureEventName: false });
  });

  it("never loads when the visitor says no before the page has loaded", async () => {
    vi.stubGlobal("document", { readyState: "loading" });

    const posthog = await loadModule();
    const start = posthog.startPostHog();
    const stop = posthog.stopPostHog();

    dispatch("pointerdown");
    dispatch("load");
    await Promise.all([start, stop]);

    expect(client.init).not.toHaveBeenCalled();
  });

  it("never loads for a visit nobody touches, and lets it stop and log out at once", async () => {
    const posthog = await loadModule();
    const start = posthog.startPostHog();

    dispatch("pointerdown", false);

    await expect(settled(start)).resolves.toBe("pending");
    expect(client.init).not.toHaveBeenCalled();
    await expect(settled(posthog.getStartedPostHog())).resolves.toBeNull();
    await expect(settled(posthog.stopPostHog())).resolves.toBeUndefined();
    expect(client.opt_out_capturing).not.toHaveBeenCalled();
  });

  it("holds the events of a visit until its first input, then sends them", async () => {
    const posthog = await loadModule();
    void posthog.startPostHog();
    const held = posthog.loadPostHog();

    await expect(settled(held)).resolves.toBe("pending");

    dispatch("touchstart");

    await expect(held).resolves.toBe(client);
  });

  it("sends no email a page shows, in a replay or an event", async () => {
    const { maskEvent, replay } = await startMasking();
    const url = "https://zoonk.test/otp?email=ana.silva%2Bzoonk%40example.com&next=today";
    const maskedUrl = "https://zoonk.test/otp?email=[email]&next=today";

    expect(replay?.maskTextSelector).toBe("*");

    expect(replay?.maskTextFn("Enviamos o código para joão.d'ávila!z@example.com.br.")).toBe(
      "Enviamos o código para [email].",
    );

    expect(replay?.maskTextFn("Oi, @ana! 2 @ R$ 3.50")).toBe("Oi, @ana! 2 @ R$ 3.50");
    expect(replay?.maskAttributeFn("href", "mailto:ana@example.com")).toBe("mailto:[email]");

    expect(
      replay?.maskCapturedNetworkRequestFn({
        duration: 1,
        entryType: "resource",
        name: url,
        startTime: 1,
      }),
    ).toMatchObject({ name: maskedUrl });

    expect(
      maskEvent?.({
        $set_once: { $initial_current_url: url },
        event: "$autocapture",
        properties: {
          $current_url: url,
          $elements: [{ $el_text: "Ana ana@example.com" }],
          at: new Date(0),
        },
        uuid: "event",
      }),
    ).toStrictEqual({
      $set_once: { $initial_current_url: maskedUrl },
      event: "$autocapture",
      properties: {
        $current_url: maskedUrl,
        $elements: [{ $el_text: "Ana [email]" }],
        at: new Date(0),
      },
      uuid: "event",
    });
  });

  it("sends no words a person typed that an address carries, in a replay or an event", async () => {
    const { maskEvent, replay } = await startMasking();
    const url = "https://zoonk.test/start?goal=live%20with%20my%20diagnosis&plan=1#top";
    const maskedUrl = "https://zoonk.test/start?goal=[words]&plan=1#top";

    expect(
      replay?.maskAttributeFn(
        "href",
        "/login?next=%2Fstart%3Fgoal%3Dask%2Bana%2540example.com%2Bmy%2Bdiagnosis",
      ),
    ).toBe("/login?next=%2Fstart%3Fgoal%3D[words]");

    expect(
      maskEvent?.({
        event: "$$heatmap",
        properties: {
          $current_url: url,
          $elements_chain: 'a:href="/buddy/new?ask=is%20my%20diagnosis%20bad"nth-child="1"',
          $heatmap_data: { [url]: [{ x: 1 }] },
        },
        uuid: "event",
      })?.properties,
    ).toStrictEqual({
      $current_url: maskedUrl,
      $elements_chain: 'a:href="/buddy/new?ask=[words]"nth-child="1"',
      $heatmap_data: { [maskedUrl]: [{ x: 1 }] },
    });
  });

  it("tells other analytics whether the page shares, even without PostHog", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "");
    const posthog = await loadModule();

    await posthog.startPostHog();

    expect(posthog.isSharingUsageData()).toBe(true);

    await posthog.stopPostHog();

    expect(posthog.isSharingUsageData()).toBe(false);
  });
});
