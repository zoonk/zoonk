import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import proxy, { config } from "./proxy";

vi.mock("server-only", () => ({}));

function request(path: string, host = "cedar.zoonk.app") {
  return new NextRequest(`https://${host}${path}`, {
    headers: { host, "x-forwarded-host": "other.example", "x-zoonk-site": "other.example" },
  });
}

describe("tenant routing", () => {
  it.each(["/other.example/en", "/other.example/en/today", "/other%2Eexample/en"])(
    "always routes %s through the requesting site",
    async (path) => {
      expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(true);

      const response = await proxy(request(path));
      const rewrite = response.headers.get("x-middleware-rewrite");

      expect(rewrite).toMatch(/^https:\/\/cedar\.zoonk\.app\/site\/en\//u);
      expect(response.headers.get("x-middleware-request-x-zoonk-site")).toBe("cedar.zoonk.app");
    },
  );

  it.each(["/other.example%2Fen", "/other.example%252Fen", "/other.example%5Cen"])(
    "never selects a tenant from %s",
    async (path) => {
      expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(true);

      const response = await proxy(request(path));

      expect(response.status).toBe(404);
    },
  );

  it("keeps public pages separate but shares the built learner shell", async () => {
    const home = await proxy(request("/", "CEDAR.ZOONK.APP."));
    const today = await proxy(request("/pt/today"));

    expect(home.headers.get("x-middleware-rewrite")).toContain("/cedar.zoonk.app/en");
    expect(today.headers.get("x-middleware-rewrite")).toContain("/site/pt/today");
  });

  it("sends the reserved sign-in address to the membership chooser", async () => {
    const response = await proxy(request("/login?next=//other.example", "www.zoonk.app"));

    expect(response.headers.get("location")).toMatch(/\/companies$/u);

    const landing = await proxy(request("/", "www.zoonk.app"));

    expect(landing.headers.get("location")).toBe("https://brands.zoonk.com/");
  });

  it("never trusts the caller's host on API calls", async () => {
    const response = await proxy(request("/v1/me/summary"));

    expect(response.headers.get("x-middleware-request-x-zoonk-site")).toBe("cedar.zoonk.app");
    expect(response.headers.get("x-middleware-request-cookie")).toBeNull();
  });

  it.each(["127.0.0.1", "api.zoonk.app", "a.b.zoonk.app"])("refuses %s", async (host) => {
    const response = await proxy(request("/", host));

    expect(response.status).toBe(404);
  });
});
