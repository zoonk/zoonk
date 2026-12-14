import { getSessionCookieName } from "@zoonk/auth/cookies";
import { BILLING_CURRENCIES, DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { API_URL, getMainPageUrl } from "@zoonk/utils/url";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import proxy, { config } from "./proxy";

const oidcToken = `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ exp: 9_999_999_999 })).toString("base64url")}.test-signature`;

describe("language in links", () => {
  const headers = { "accept-language": "pt-BR", cookie: "ZOONK_LOCALE=de" };

  it("opens English legal links in English and leaves shared links to the reader", async () => {
    const terms = getMainPageUrl({ locale: "en", path: "/terms#fair-use" });
    const response = await proxy(new NextRequest(terms, { headers }));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-request-x-next-intl-locale")).toBe("en");

    expect(response.headers.get("link")).toContain(
      '<https://www.zoonk.com/terms>; rel="canonical"',
    );

    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-middleware-set-cookie")).toBeNull();

    const shared = await proxy(new NextRequest("https://www.zoonk.com/plan-link/abc", { headers }));

    expect(shared.headers.get("location")).toBe("https://www.zoonk.com/de/plan-link/abc");
  });

  it("keeps an explicit English home in English through the session redirect", async () => {
    const response = await proxy(
      new NextRequest("https://www.zoonk.com/en?goal=1", {
        headers: {
          ...headers,
          cookie: `${headers.cookie}; ${getSessionCookieName({ secure: true })}=token`,
        },
      }),
    );

    expect(response.headers.get("location")).toBe("https://www.zoonk.com/en/today?goal=1");
  });
});

describe("catalog locale routing", () => {
  it.each(["/b/zoonk/c/computer-science"])(
    "applies the saved locale to unprefixed catalog path %s",
    async (path) => {
      const request = new NextRequest(`https://www.zoonk.com${path}?review=true`, {
        headers: { "accept-language": "pt-BR", cookie: "ZOONK_LOCALE=de" },
      });

      const response = await proxy(request);

      expect(response.status).toBe(307);

      expect(response.headers.get("location")).toBe(`https://www.zoonk.com/de${path}?review=true`);

      expect(response.headers.get("set-cookie")).toBeNull();
      expect(response.headers.get("link")).toBeNull();
    },
  );

  it("normalizes an encoded course URL without changing the saved locale", async () => {
    const response = await proxy(
      new NextRequest("https://www.zoonk.com/pt/b/zoonk/c/ciencia%2Dda-computacao-pt", {
        headers: { "accept-language": "fr-FR", cookie: "ZOONK_LOCALE=de" },
      }),
    );

    expect(response.status).toBe(200);

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://www.zoonk.com/pt/b/zoonk/c/ciencia-da-computacao-pt",
    );

    expect(response.headers.get("x-middleware-request-x-next-intl-locale")).toBe("pt");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-middleware-set-cookie")).toBeNull();
    expect(response.headers.get("link")).toBeNull();
  });
});

describe("pricing in the visitor's currency", () => {
  it("serves the pricing page's variant in the currency of the visitor's country at /pricing", async () => {
    const [brazil, germany, prefixed] = await Promise.all([
      proxy(
        new NextRequest("https://www.zoonk.com/pricing", {
          headers: { "accept-language": "en-US", "x-vercel-ip-country": "BR" },
        }),
      ),
      proxy(
        new NextRequest("https://www.zoonk.com/pricing?ref=nav", {
          headers: { "accept-language": "en-US", "x-vercel-ip-country": "DE" },
        }),
      ),
      proxy(
        new NextRequest("https://www.zoonk.com/pt/pricing", {
          headers: { "accept-language": "pt-BR", "x-vercel-ip-country": "BR" },
        }),
      ),
    ]);

    expect(brazil.headers.get("x-middleware-rewrite")).toBe("https://www.zoonk.com/en/pricing/brl");

    expect(germany.headers.get("x-middleware-rewrite")).toBe(
      "https://www.zoonk.com/en/pricing/eur?ref=nav",
    );

    expect(prefixed.headers.get("x-middleware-rewrite")).toBe(
      "https://www.zoonk.com/pt/pricing/brl",
    );

    expect(prefixed.headers.get("x-middleware-request-x-next-intl-locale")).toBe("pt");
  });
});

describe("static pages set no cookies", () => {
  const sessionCookie = `${getSessionCookieName({ secure: true })}=token`;

  it.each(["/", "/pricing", "/courses/science", "/b/ai/c/computer-science"])(
    "answers %s without Set-Cookie, for a visitor and for a session",
    async (path) => {
      const language = path.startsWith("/pt") ? "pt-BR" : "en-US";

      const responses = await Promise.all(
        [undefined, sessionCookie].map((cookie) =>
          proxy(
            new NextRequest(`https://www.zoonk.com${path}`, {
              headers: {
                "accept-language": language,
                "x-vercel-ip-country": "BR",
                ...(cookie && { cookie }),
              },
            }),
          ),
        ),
      );

      for (const response of responses) {
        expect(response.headers.get("set-cookie")).toBeNull();
      }
    },
  );

  it.each(["/pt/pricing", "/pt", "/fr/terms"])(
    "answers %s in another language than the saved one or the browser's without changing either",
    async (path) => {
      const [savedGerman, englishBrowser, sessionSavedSpanish] = await Promise.all([
        proxy(
          new NextRequest(`https://www.zoonk.com${path}`, {
            headers: { "accept-language": "en-US", cookie: "ZOONK_LOCALE=es" },
          }),
        ),
        proxy(
          new NextRequest(`https://www.zoonk.com${path}`, {
            headers: { "accept-language": "en-US" },
          }),
        ),
        proxy(
          new NextRequest(`https://www.zoonk.com${path}`, {
            headers: { "accept-language": "en-US", cookie: `ZOONK_LOCALE=es; ${sessionCookie}` },
          }),
        ),
      ]);

      for (const response of [savedGerman, englishBrowser, sessionSavedSpanish]) {
        expect(response.headers.get("set-cookie")).toBeNull();
        expect(response.headers.get("x-middleware-set-cookie")).toBeNull();
      }
    },
  );
});

describe("proxy matcher", () => {
  it.each([
    "/",
    "/pt",
    "/en",
    "/en/terms",
    "/pt/map/atoms",
    "/pt/pricing",
    "/pt/pricing/xyz",
    "/pricing/brl",
    "/pt/courses",
    "/pt/courses/science",
    "/pt/courses/missing",
    "/v1/example.json",
    "/b/ai/c/course",
    "/b/ai/c/course/ch/chapter?_rsc=1",
    "/xx/b/ai/c/course",
    "/PT/b/ai/c/course",
    "/pt/b/ai/c/encoded%2Dcourse",
    "/pt/b/ai",
    "/pt/b/ai/c/course/ch",
    "/pt/b/ai/c/course/missing",
    "/pt/b/ai/c/course/ch/chapter/l/lesson/more",
  ])("keeps routing, link headers and localized errors for %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each([
    ...SUPPORTED_LOCALES.map((locale) => `/${locale}/b/ai/c/course`),
    "/pt/b/ai/c/course/share-card",
    "/pt/b/ai/c/course/ch/chapter",
    "/pt/b/ai/c/course/ch/chapter/l/lesson",
    "/pt/b/ai/c/course?_rsc=1",
    "/pt/b/ai/c/course.rsc",
    "/pt/b/ai/c/course.segments/_tree.segment.rsc",
    "/en/map/atoms",
    ...BILLING_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY).map(
      (currency) => `/pt/pricing/${currency}`,
    ),
  ])("skips %s, which gets its language from the route and needs no proxy headers", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });

  it.each([
    "/api/auth/session",
    "/auth/callback",
    "/_next/static/chunks/app.js",
    "/149e9513-01fa-4fb0-aad4-566afd725d1b/2d206a39-8ed7-437e-a3be-862e0f06eea3/session",
    "/.well-known/workflow/v1/flow",
    "/images/course.webp",
  ])("ignores non-localized path %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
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

  it.each(["production"])("does not proxy API requests in %s", async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment);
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
