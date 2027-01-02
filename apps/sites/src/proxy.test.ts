import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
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

async function lead(path: string, accept = "text/html") {
  const asked = request(path);
  asked.headers.set("accept", accept);
  const response = await proxy(asked);
  return new URL(response.headers.get("x-middleware-rewrite") ?? asked.url).pathname;
}

describe("tenant routing", () => {
  it.each(["/other.example/en", "/other.example/en/learn", "/other%2Eexample/en"])(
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

  it("serves every company's pages from one built shell", async () => {
    const home = await proxy(request("/", "CEDAR.ZOONK.APP."));
    const today = await proxy(request("/pt/learn"));

    expect(home.headers.get("x-middleware-rewrite")).toContain("/site/en");
    expect(today.headers.get("x-middleware-rewrite")).toContain("/site/pt/learn");
  });

  it("opens in the language the reader picked before, whatever the browser asks for", async () => {
    const picked = new NextRequest("https://cedar.zoonk.app/learn", {
      headers: { "accept-language": "pt-BR", cookie: "ZOONK_LOCALE=en", host: "cedar.zoonk.app" },
    });

    const response = await proxy(picked);

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toContain("/site/en/learn");
  });

  it("keeps a language written in the address, whatever the browser asks for", async () => {
    const english = new NextRequest("https://cedar.zoonk.app/en/learn", {
      headers: { "accept-language": "pt-BR", host: "cedar.zoonk.app" },
    });

    const response = await proxy(english);

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toContain("/site/en/learn");
  });

  it("answers crawlers with the requesting company's own files", async () => {
    const response = await proxy(request("/robots.txt"));

    expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/api\/robots$/u);
    expect(response.headers.get("x-middleware-request-x-zoonk-site")).toBe("cedar.zoonk.app");
  });

  it("answers an AI agent with a page as text, and everyone else with the page", async () => {
    await expect(lead("/llms.txt")).resolves.toBe("/api/text/main");
    await expect(lead("/pt/llms.txt")).resolves.toBe("/api/text/pt");
    await expect(lead("/courses/lamps.md")).resolves.toBe("/api/text/en/courses/lamps");
    await expect(lead("/pt/lessons/a/b.md")).resolves.toBe("/api/text/pt/lessons/a/b");
    await expect(lead("/lessons/a/b", "text/markdown")).resolves.toBe("/api/text/en/lessons/a/b");
    await expect(lead("/lessons/a/b")).resolves.toBe("/site/en/lessons/a/b");
    await expect(lead("/dashboard", "text/markdown")).resolves.toBe("/site/en/dashboard");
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

  it("passes only the account's session on, and never from a company's own domain", async () => {
    const session = getSessionCookieName({ secure: true });

    const read = async (host: string) => {
      const response = await proxy(
        new NextRequest(`https://${host}/v1/me/summary`, {
          headers: { cookie: `${session}=signed%2Btoken; other=private`, host },
        }),
      );

      return response.headers.get("x-middleware-request-cookie");
    };

    await expect(read("cedar.zoonk.app")).resolves.toBe(`${session}=signed%2Btoken`);
    await expect(read("cedar.example")).resolves.toBeNull();
  });

  it("refuses a write another company's page sends with the learner's session", async () => {
    const response = await proxy(
      new NextRequest("https://cedar.zoonk.app/v1/feedback", {
        headers: {
          cookie: `${getSessionCookieName({ secure: true })}=token`,
          host: "cedar.zoonk.app",
          origin: "https://other.zoonk.app",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("x-middleware-request-cookie")).toBeNull();
  });

  it("shows a lesson inside another page to anyone alike, only at the zoonk.app address", async () => {
    const path = `/en/embed/${randomUUID()}`;

    const embed = async (host: string) =>
      proxy(
        new NextRequest(`https://${host}${path}`, {
          headers: {
            "accept-language": "pt-BR",
            authorization: "Bearer caller",
            cookie: `${getSessionCookieName({ secure: true })}=token`,
            host,
          },
        }),
      );

    const [shown, onOwnDomain] = await Promise.all([
      embed("cedar.zoonk.app"),
      embed("cedar.example"),
    ]);

    expect(shown.headers.get("location")).toBeNull();

    expect(shown.headers.get("x-middleware-rewrite")).toBe(
      `https://cedar.zoonk.app${path.replace("/en/embed/", "/embed/en/cedar/")}`,
    );

    expect(shown.headers.get("x-middleware-request-cookie")).toBeNull();
    expect(shown.headers.get("x-middleware-request-authorization")).toBeNull();
    expect(onOwnDomain.status).toBe(404);
  });

  it.each(["127.0.0.1", "api.zoonk.app", "a.b.zoonk.app"])("refuses %s", async (host) => {
    const response = await proxy(request("/", host));

    expect(response.status).toBe(404);
  });
});

const learnerGroups = new Set(
  "call-page catalog challenges chapters checkpoints code-languages code-runs countries courses essays feedback generations goals items language-conversations language-units learn lessons material-questions mocks pronunciation-reviews pronunciation-rounds questions ready-lessons research sources speech-clips spoken-takes steps study-sessions teaching-changes today uploads".split(
    " ",
  ),
);

function siteRoute(path: string) {
  const [root] = path.split("/");

  return (
    (root &&
      learnerGroups.has(root) &&
      // A goal's list of maps is a page of zoonk.com's.
      !/mind-maps(?:\/generations)?$/u.test(path) &&
      !path.includes("certificates") &&
      // Only the first apps in the stores call these.
      !path.includes("/connections") &&
      !path.includes("/mistake-pattern")) ||
    path.startsWith("library/lessons/") ||
    [
      "brands/[brandSlug]/asks",
      "brands/[brandSlug]/company-lesson-words",
      "brands/[brandSlug]/lessons/[lessonId]/visits",
      "me/brands/[brandId]/follow",
      "me/products/[productId]/follow",
      "me/openings/[openingId]/known-lines",
      "me/completed-lessons",
      "me/summary",
      "me/learning-profile",
      "me/onboarding-resume",
      "me/allowance",
    ].includes(path)
  );
}

describe("site access to public API operations", () => {
  const base = fileURLToPath(new URL("../../api/src/app/v1/", import.meta.url));

  const routes = readdirSync(base, { encoding: "utf8", recursive: true }).filter((path) =>
    path.endsWith("/route.ts"),
  );

  const operations = routes.flatMap((file) => {
    const source = readFileSync(join(base, file), "utf8");
    const path = file.slice(0, -"/route.ts".length);
    const methods = new Set(source.match(/\b(?:GET|POST|PUT|DELETE|PATCH)\b/gu));
    return [...methods].map((method) => ({ method, path }));
  });

  it.each(operations)("limits the site token on $method $path", async ({ method, path }) => {
    const host = "cedar.example";
    const origin = `https://${host}`;
    const token = randomUUID();
    const concrete = path.replace("[section]", "0").replaceAll(/\[[^/]+?\]/gu, () => randomUUID());

    const response = await proxy(
      new NextRequest(`${origin}/v1/${concrete}`, {
        headers: {
          authorization: "Bearer caller",
          cookie: `${SITE_COOKIE}=${token}`,
          host,
          origin,
        },
        method,
      }),
    );

    const allowed = siteRoute(path);

    expect(response.headers.has("x-middleware-rewrite")).toBe(allowed);

    expect(response.headers.get("x-middleware-request-authorization")).toBe(
      allowed ? `Bearer ${token}` : null,
    );

    expect(response.status).toBe(allowed ? 200 : 404);
  });
});
