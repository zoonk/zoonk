import { afterEach, describe, expect, it, vi } from "vitest";

const CENTRAL_SIGN_OUT = "/v1/auth/sign-out";

/**
 * A failing host can't be produced on demand with the real servers, so the browser's fetch is
 * stubbed before the client loads, since Better Auth keeps the `fetch` it finds then.
 */
async function loadLogoutInBrowser({
  app,
  central,
}: {
  app: "fails" | "succeeds";
  central: "fails" | "succeeds";
}) {
  const location = { href: "http://localhost:3000/today" };

  vi.stubGlobal("location", location);

  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    const outcome = url.includes(CENTRAL_SIGN_OUT) ? central : app;

    if (outcome === "fails") {
      throw new TypeError("Failed to fetch");
    }

    return Response.json({ success: true });
  });

  vi.resetModules();
  const { logout } = await import("./client");

  return { location, logout };
}

describe("logout", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("leaves the signed-in page once this app's session ended, even when central auth can't be reached", async () => {
    const { location, logout } = await loadLogoutInBrowser({ app: "succeeds", central: "fails" });

    await logout();

    expect(location.href).toBe("/");
  });

  it("stays on the page when this app's session didn't end", async () => {
    const { location, logout } = await loadLogoutInBrowser({ app: "fails", central: "succeeds" });

    await logout();

    expect(location.href).toBe("http://localhost:3000/today");
  });
});

describe("ending a session for whoever sits down next", () => {
  type Host = { ends: boolean; isReachable?: boolean };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Each address keeps a session of its own until it's asked to end it. */
  async function endOnBoth(hosts: { api: Host; app: Host }): Promise<boolean> {
    const signedIn = { api: true, app: true };
    vi.stubGlobal("location", { href: "http://localhost:3302/today" });

    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      const host = url.includes("/v1/auth/") ? "api" : "app";

      if (hosts[host].isReachable === false) {
        throw new TypeError("Failed to fetch");
      }

      if (url.includes("/sign-out")) {
        signedIn[host] = !hosts[host].ends;
        return Response.json({ success: true });
      }

      return Response.json(signedIn[host] ? { session: { id: "1" }, user: { id: "1" } } : null);
    });

    vi.resetModules();
    const { endSessionForNextPerson } = await import("./client");
    return endSessionForNextPerson();
  }

  it("is done once both addresses say nobody is signed in", async () => {
    await expect(endOnBoth({ api: { ends: true }, app: { ends: true } })).resolves.toBe(true);
  });

  it.each([
    ["central auth keeps its session", { api: { ends: false }, app: { ends: true } }],
    ["this app keeps its session", { api: { ends: true }, app: { ends: false } }],
    [
      "central auth can't be reached",
      { api: { ends: true, isReachable: false }, app: { ends: true } },
    ],
  ])("isn't while %s", async (_, hosts) => {
    await expect(endOnBoth(hosts)).resolves.toBe(false);
  });
});
