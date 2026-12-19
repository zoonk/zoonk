import { afterEach, describe, expect, it, vi } from "vitest";

const OWN = "dpl_open_tab";
const LIVE = "dpl_live";
const API_URL = "https://api.zoonk.com";

type Listener = (event?: unknown) => void;

function settle() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function openTab({
  reloadedFrom,
  served,
  stream,
  typed = "",
  write = Promise.resolve(200),
}: {
  reloadedFrom?: string;
  served: string;
  stream?: ReadableStream;
  typed?: string;
  write?: Promise<number>;
}) {
  const listeners = new Map<string, Listener[]>();

  const listen = (type: string, listener: Listener) =>
    listeners.set(type, [...(listeners.get(type) ?? []), listener]);

  const stored = new Map<string, string>(
    reloadedFrom ? [["release-reloaded-from", reloadedFrom]] : [],
  );

  const reload = vi.fn();
  const asked: { headers: HeadersInit | undefined; url: string }[] = [];

  vi.stubEnv("NEXT_DEPLOYMENT_ID", OWN);

  vi.stubGlobal("location", {
    href: "https://www.zoonk.com/en/learn/lesson",
    origin: "https://www.zoonk.com",
    reload,
  });

  vi.stubGlobal("document", {
    addEventListener: listen,
    querySelectorAll: () => [{ disabled: false, readOnly: false, type: "number", value: typed }],
    visibilityState: "visible",
  });

  vi.stubGlobal("addEventListener", listen);

  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    removeItem: (key: string) => stored.delete(key),
    setItem: (key: string, value: string) => stored.set(key, value),
  });

  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    asked.push({ headers: init?.headers, url });

    return url === "/api/release"
      ? new Response(served)
      : new Response(stream ?? null, { status: await write });
  });

  vi.resetModules();
  const release = await import("./release");
  release.watchRelease({ apiUrl: API_URL });

  return {
    asked,
    holdReload: release.holdReload,
    reload,
    returnToTab: async () => {
      listeners.get("visibilitychange")?.forEach((listener) => listener());
      await settle();
    },
    save: async (url = "/en/learn/lesson") => {
      await globalThis.fetch(url, { method: "POST" });
      await settle();
    },
  };
}

describe("an open tab after a release", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("reloads on return once Skew Protection no longer serves its deployment", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const tab = await openTab({ served: LIVE });

    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();

    expect(tab.asked).toContainEqual({ headers: { "x-deployment-id": OWN }, url: "/api/release" });
    expect(tab.reload).toHaveBeenCalledOnce();
  });

  it("keeps the page while its deployment still answers, the release before the live one included", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const tab = await openTab({ served: OWN });

    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();

    expect(tab.asked.map(({ url }) => url)).toStrictEqual(["/api/release"]);
    expect(tab.reload).not.toHaveBeenCalled();
  });

  it("keeps what the learner typed and hasn't sent, such as an exam score, until a later return", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const tab = await openTab({ served: LIVE, typed: "87" });

    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();

    expect(tab.reload).not.toHaveBeenCalled();
  });

  it("keeps a recording under way until a later return", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const tab = await openTab({ served: LIVE });
    const release = tab.holdReload();

    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();

    expect(tab.reload).not.toHaveBeenCalled();

    release();
    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();

    expect(tab.reload).toHaveBeenCalledOnce();
  });

  it("reloads when a save fails because the server no longer has the tab's Server Action", async () => {
    const tab = await openTab({ served: LIVE, write: Promise.resolve(404) });

    await tab.save();

    expect(tab.reload).toHaveBeenCalledOnce();
  });

  it("waits for an answer still on its way to the API before it reloads", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const answer = Promise.withResolvers<number>();
    const tab = await openTab({ served: LIVE, write: answer.promise });

    const saving = tab.save(`${API_URL}/v1/spoken-answers`);
    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();

    expect(tab.reload).not.toHaveBeenCalled();

    answer.resolve(200);
    await saving;

    expect(tab.reload).toHaveBeenCalledOnce();
  });

  it("waits for a streamed answer, such as a code run's result, to finish", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const body = Promise.withResolvers<ReadableStreamDefaultController>();
    const stream = new ReadableStream({ start: (controller) => body.resolve(controller) });
    const tab = await openTab({ served: LIVE, stream });

    await tab.save(`${API_URL}/v1/code-runs`);
    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();

    expect(tab.reload).not.toHaveBeenCalled();

    const controller = await body.promise;
    controller.close();
    await settle();

    expect(tab.reload).toHaveBeenCalledOnce();
  });

  it("keeps work the learner starts while the release is checked", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const answer = Promise.withResolvers<number>();
    const tab = await openTab({ served: LIVE, write: answer.promise });

    const saving = tab.save();
    vi.advanceTimersByTime(60_000);
    await tab.returnToTab();
    tab.holdReload();
    answer.resolve(200);
    await saving;

    expect(tab.reload).not.toHaveBeenCalled();
  });

  it("doesn't reload again when the reload came back on the same deployment", async () => {
    const tab = await openTab({ reloadedFrom: OWN, served: LIVE, write: Promise.resolve(404) });

    await tab.save();

    expect(tab.reload).not.toHaveBeenCalled();
  });
});
