import { afterEach, describe, expect, it, vi } from "vitest";

const OWN = "dpl_open_tab";
const LIVE = "dpl_live";

type Listener = (event?: unknown) => void;

function settle() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function openTab({ served, write = 200 }: { served: string; write?: number }) {
  const listeners = new Map<string, Listener[]>();

  const listen = (type: string, listener: Listener) =>
    listeners.set(type, [...(listeners.get(type) ?? []), listener]);

  const stored = new Map<string, string>();
  const reload = vi.fn();
  const asked: { headers: HeadersInit | undefined; url: string }[] = [];

  vi.stubEnv("NEXT_DEPLOYMENT_ID", OWN);

  vi.stubGlobal("location", {
    href: "https://www.zoonk.com/en/learn/lesson",
    origin: "https://www.zoonk.com",
    reload,
  });

  vi.stubGlobal("document", { addEventListener: listen, visibilityState: "visible" });
  vi.stubGlobal("addEventListener", listen);

  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });

  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    asked.push({ headers: init?.headers, url });

    return url === "/api/release" ? new Response(served) : new Response(null, { status: write });
  });

  vi.resetModules();
  const release = await import("./release");
  release.watchRelease();

  return {
    asked,
    reload,
    returnToTab: async () => {
      listeners.get("visibilitychange")?.forEach((listener) => listener());
      await settle();
    },
    save: async () => {
      await globalThis.fetch("/en/learn/lesson", { method: "POST" });
      await settle();
    },
    stored,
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

  it("reloads when a save fails because the server no longer has the tab's Server Action", async () => {
    const tab = await openTab({ served: LIVE, write: 404 });

    await tab.save();

    expect(tab.reload).toHaveBeenCalledOnce();
  });

  it("doesn't reload again when the reload came back on the same deployment", async () => {
    const tab = await openTab({ served: LIVE, write: 404 });
    tab.stored.set("release-reloaded-from", OWN);

    await tab.save();

    expect(tab.reload).not.toHaveBeenCalled();
  });
});
