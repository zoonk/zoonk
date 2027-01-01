import { getSessionCookieName } from "@zoonk/auth/cookies";
import { LOCALE_HEADER } from "@zoonk/learner-web/i18n/routing";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { API_URL } from "@zoonk/utils/url";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import proxy, { config } from "./proxy";

const oidcToken = `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ exp: 9_999_999_999 })).toString("base64url")}.test-signature`;

const SITE = "https://www.zoonk.com";
const SESSION = `${getSessionCookieName({ secure: true })}=token`;

describe("the proxy's matcher", () => {
  it.each([
    "/",
    "/pricing",
    "/pt",
    "/pt/learn",
    "/b/ai/c/japanese/ch/kana",
    "/api/auth/get-session",
  ])("leaves %s to the CDN, which runs no code for it", (path) => {
    const url = `${SITE}${path}`;

    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });
});

describe("somebody's page", () => {
  it.each([
    { opens: "/en/people/lena", path: "/@Lena" },
    { cookie: SESSION, opens: "/en/readers/lena/skills/1", path: "/@lena/skills/1" },
    ...SUPPORTED_LOCALES.map((language) => ({
      opens: `/${language}/people/lena`,
      path: `/${language}/@lena`,
    })),
  ])("opens $path from $opens", async ({ cookie = "", opens, path }) => {
    const url = `${SITE}${path}`;
    const response = await proxy(new NextRequest(url, { headers: { cookie } }));

    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    expect(response.headers.get("x-middleware-rewrite")).toBe(`${SITE}${opens}`);
  });
});

describe("a Server Action", () => {
  it.each([
    { language: "en", path: "/" },
    { language: "en", path: "/learn" },
    { language: "pt", path: "/pt/learn" },
    { language: "ja", path: "/ja/@lena" },
  ])("sent from $path is told the page's language, $language", async ({ language, path }) => {
    const url = `${SITE}${path}`;
    const headers = { "next-action": "id" };
    const response = await proxy(new NextRequest(url, { headers, method: "POST" }));

    expect(unstable_doesMiddlewareMatch({ config, headers, url })).toBe(true);

    expect(response.headers.get(`x-middleware-request-${LOCALE_HEADER.toLowerCase()}`)).toBe(
      language,
    );
  });
});

describe("protected preview API proxy", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_OIDC_TOKEN", oidcToken);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("forwards bearer auth and query parameters while replacing platform auth and removing cookies", async () => {
    const response = await proxy(
      new NextRequest("https://main.zoonk.dev/v1/generations?startIndex=4", {
        headers: {
          authorization: "Bearer user-token",
          "content-type": "application/json",
          cookie: "session=browser-cookie",
          origin: "https://main.zoonk.dev",
          "x-generation-visitor-id": "visitor-id",
          "x-vercel-oidc-token": "untrusted-inbound-token",
          "x-vercel-protection-bypass": "untrusted-bypass",
          "x-vercel-trusted-oidc-idp-token": "untrusted-token",
        },
        method: "POST",
      }),
    );

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      `${API_URL}/v1/generations?startIndex=4`,
    );

    expect(response.headers.get("x-middleware-request-authorization")).toBe("Bearer user-token");

    expect(response.headers.get("x-middleware-request-x-generation-visitor-id")).toBe("visitor-id");

    expect(response.headers.get("x-middleware-request-x-vercel-trusted-oidc-idp-token")).toBe(
      oidcToken,
    );

    expect(response.headers.get("x-middleware-request-cookie")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-vercel-protection-bypass")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-vercel-oidc-token")).toBeNull();
  });

  it.each([undefined, "https://other.example"])(
    "rejects unsafe origin %s before retrieving platform credentials",
    async (origin) => {
      const response = await proxy(
        new NextRequest("https://main.zoonk.dev/v1/feedback", {
          headers: origin ? { origin } : {},
          method: "POST",
        }),
      );

      expect(response.status).toBe(403);
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    },
  );

  it("does not proxy API requests in production", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const response = await proxy(new NextRequest("https://www.zoonk.com/v1/generations"));

    expect(response.status).toBe(404);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it.each(["/v1/auth", "/v1/auth/sign-in/social"])(
    "keeps central auth path %s off the proxy",
    async (path) => {
      const response = await proxy(new NextRequest(`https://main.zoonk.dev${path}`));

      expect(response.status).toBe(404);
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    },
  );
});
