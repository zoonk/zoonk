import { API_URL } from "@zoonk/utils/url";
import { USAGE_DATA_COOKIE } from "@zoonk/utils/usage-data";
import { describe, expect, it, vi } from "vitest";
import { getLoginReturnPath, getUsageDataSharing, startOneTimeTokenLogin } from "./ott-login-route";
import { getLoginStateCookieName } from "./ott-state";
import type * as NextServer from "next/server";

const { NextRequest } = await vi.importActual<typeof NextServer>("next/server");

function getAuthUrl(response: Response): URL {
  return new URL(response.headers.get("location") ?? "");
}

function getCallbackUrl(response: Response): URL {
  return new URL(getAuthUrl(response).searchParams.get("redirectTo") ?? "");
}

function getUsageDataParam(headers: Record<string, string>): string | null {
  const request = new NextRequest("http://localhost:3000/login", { headers });

  const response = startOneTimeTokenLogin({
    callbackPath: "/auth/callback",
    locale: "en",
    request,
    shareUsageData: getUsageDataSharing(request),
  });

  return getAuthUrl(response).searchParams.get("usageData");
}

function returnFrom({ login = "/login", page }: { login?: string; page?: string }) {
  const headers = page ? { referer: new URL(page, "https://zoonk.com").href } : undefined;

  return getLoginReturnPath(
    new NextRequest(new URL(login, "https://zoonk.com"), {
      headers: { host: "zoonk.com", ...headers },
    }),
  );
}

describe(startOneTimeTokenLogin, () => {
  it("binds a new state to the browser and sends it to central auth in its language", () => {
    const response = startOneTimeTokenLogin({
      callbackPath: "/auth/callback?next=%2Fpt%2Flearn",
      locale: "pt",
      request: new NextRequest("http://localhost:3000/pt/login"),
    });

    const authUrl = getAuthUrl(response);
    const callbackUrl = getCallbackUrl(response);
    const state = callbackUrl.searchParams.get("state");
    const cookie = response.headers.get("set-cookie") ?? "";

    expect(response.status).toBe(307);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(`${authUrl.origin}${authUrl.pathname}`).toBe(new URL("/auth/login", API_URL).href);
    expect(authUrl.searchParams.get("locale")).toBe("pt");
    expect(authUrl.searchParams.get("error")).toBeNull();

    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toBe(
      "http://localhost:3000/auth/callback",
    );

    expect(callbackUrl.searchParams.get("next")).toBe("/pt/learn");
    expect(state).toMatch(/^[\da-f]+-[\da-f]{64}$/u);
    expect(cookie).toContain(`${getLoginStateCookieName(state ?? "")}=${state};`);
    expect(cookie).toContain("Path=/;");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain("Secure");
  });

  it("comes back to the address the browser is on behind a proxy, over https", () => {
    const response = startOneTimeTokenLogin({
      callbackPath: "/auth/callback",
      locale: "en",
      request: new NextRequest("http://localhost:3000/login", {
        headers: {
          "x-forwarded-host": "zoonk.com, internal.example",
          "x-forwarded-proto": "https",
        },
      }),
    });

    expect(getCallbackUrl(response).origin).toBe("https://zoonk.com");
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it("tells central auth what this browser decided about usage data, which its cookie can't carry there", () => {
    expect(getUsageDataParam({ "x-vercel-ip-country": "BR" })).toBe("on");
    expect(getUsageDataParam({ "x-vercel-ip-country": "DE" })).toBeNull();

    expect(
      getUsageDataParam({ cookie: `${USAGE_DATA_COOKIE}=off`, "x-vercel-ip-country": "BR" }),
    ).toBe("off");

    expect(
      getUsageDataParam({ cookie: `${USAGE_DATA_COOKIE}=on`, "x-vercel-ip-country": "DE" }),
    ).toBe("on");
  });

  it("sends no usage-data choice for an app that can't read the visitor's, such as Admin", () => {
    const response = startOneTimeTokenLogin({
      callbackPath: "/auth/callback",
      locale: "en",
      request: new NextRequest("http://localhost:3000/login", {
        headers: { cookie: `${USAGE_DATA_COOKIE}=off`, "x-vercel-ip-country": "BR" },
      }),
    });

    expect(getAuthUrl(response).searchParams.get("usageData")).toBeNull();
  });

  it("makes the router load the page as a document instead of binding a state", () => {
    const response = startOneTimeTokenLogin({
      callbackPath: "/auth/callback",
      locale: "en",
      request: new NextRequest("http://localhost:3000/login", { headers: { rsc: "1" } }),
    });

    expect(response.status).toBe(204);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

describe(getLoginReturnPath, () => {
  it.each([
    "/features/mind-maps",
    "/pt/m/abc",
    "/map/photosynthesis?view=text",
    "/ask/1",
    "/pricing",
  ])("brings whoever signs up on %s back to it", (page) => {
    expect(returnFrom({ page })).toBe(page);
  });

  it("comes back to the page its link names over the one it was on", () => {
    expect(returnFrom({ login: "/login?next=%2Flearn", page: "/pricing" })).toBe("/learn");
  });

  it.each([
    "/login",
    "/pt/login",
    "/auth/callback?ott=1",
    "/api/site-login",
    "https://evil.example/map/x",
  ])("never comes back to %s", (page) => {
    expect(returnFrom({ page })).toBeNull();
  });

  it("names no page when the browser sends none", () => {
    expect(returnFrom({})).toBeNull();
  });
});
