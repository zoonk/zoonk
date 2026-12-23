import { needsUpdate } from "@/lib/client-update";
import { API_URL } from "@zoonk/utils/url";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

const INTERNAL_API_ORIGIN = "http://localhost:4284";
const FOREIGN_ORIGIN = "https://example.com";

describe(proxy, () => {
  it("passes the main app's server calls that name the API's public origin behind Portless", () => {
    const request = new NextRequest(
      `${INTERNAL_API_ORIGIN}/v1/goal-understandings/id/generations`,
      {
        headers: { cookie: "better-auth.session_token=test", origin: new URL(API_URL).origin },
        method: "POST",
      },
    );

    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets the apps read the server's clock from a stream's Date header", () => {
    const request = new NextRequest(`${INTERNAL_API_ORIGIN}/v1/generations/run/events`, {
      headers: { origin: "https://www.zoonk.com" },
    });

    const response = proxy(request);

    expect(response.headers.get("access-control-allow-origin")).toBe("https://www.zoonk.com");
    expect(response.headers.get("access-control-expose-headers")).toBe("Date, Content-Disposition");
  });

  it("blocks cookie-authenticated API requests from a different origin", async () => {
    const request = new NextRequest(`${INTERNAL_API_ORIGIN}/v1/courses`, {
      headers: { cookie: "better-auth.session_token=test", origin: FOREIGN_ORIGIN },
      method: "POST",
    });

    const response = proxy(request);

    expect(response.status).toBe(403);

    await expect(response.json()).resolves.toStrictEqual({
      error: { code: "FORBIDDEN", message: "Same-origin request required" },
    });
  });

  it("passes cookie-free bearer requests without an origin", () => {
    const request = new NextRequest(`${INTERNAL_API_ORIGIN}/v1/me`, {
      headers: { authorization: "Bearer test" },
      method: "DELETE",
    });

    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("tells an app older than the oldest supported one to update, even on a refusal", () => {
    const old = { "Zoonk-Client": "ios/0.0.1" };

    const served = proxy(new NextRequest(`${INTERNAL_API_ORIGIN}/v1/courses`, { headers: old }));

    const refused = proxy(
      new NextRequest(`${INTERNAL_API_ORIGIN}/v1/courses`, {
        headers: { ...old, cookie: "better-auth.session_token=test", origin: FOREIGN_ORIGIN },
        method: "POST",
      }),
    );

    const web = proxy(new NextRequest(`${INTERNAL_API_ORIGIN}/v1/courses`));

    expect(served.headers.get("x-middleware-next")).toBe("1");
    expect(served.headers.get("zoonk-update")).toBe("required");
    expect(refused.status).toBe(403);
    expect(refused.headers.get("zoonk-update")).toBe("required");
    expect(web.headers.has("zoonk-update")).toBe(false);
  });
});

describe(needsUpdate, () => {
  const builds = { android: { oldest: "2.13.0" }, ios: { oldest: "3.0.0" } };

  it.each(["android/2.9.0", "android/2.12.9", "android/1.20.0", "ios/2.13.0"])(
    "%s is too old",
    (client) => {
      expect(needsUpdate(client, builds)).toBe(true);
    },
  );

  it.each([
    "android/2.13.0",
    "android/2.13.1",
    "android/2.100.0",
    "android/3.0.0",
    "ios/3.0.0",
    "android/2.9",
    "android/2.9.0-debug",
    "Android/2.9.0",
    "windows/1.0.0",
    "constructor/1.0.0",
    "garbage",
    "",
    null,
  ])("%s is left alone", (client) => {
    expect(needsUpdate(client, builds)).toBe(false);
  });
});
