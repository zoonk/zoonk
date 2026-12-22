import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { type Page } from "@playwright/test";
import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { authorizeSite } from "@zoonk/auth/site-login";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { type Account, CURRENT, ELSEWHERE, PERSONAL, siteAccount, siteToken } from "./site-account";

const routes = readdirSync(join(process.cwd(), "src/app/[host]/[lang]"), {
  encoding: "utf8",
  recursive: true,
})
  .filter((file) => file.endsWith("page.tsx"))
  .map((file) =>
    file
      .split("/")
      .filter((part) => !(part.startsWith("(") || part === "page.tsx"))
      .join("/"),
  );

function fill(route: string, ids: Record<string, string | undefined>) {
  return route.replaceAll(
    /\[(?<key>[^/]+?)\]/gu,
    (_match, key: string) => ids[key] ?? randomUUID(),
  );
}

// Keep the browser's origin and cookie jar, and send only the invented hosts to the local Next server.
async function openSite({
  page,
  baseURL,
  host,
  cookie,
}: {
  page: Page;
  baseURL: string;
  host: string;
  cookie: string;
}) {
  const origin = `https://${host}`;

  const cookies = cookie
    .split("; ")
    .filter((entry) => !entry.startsWith(`${SESSION_HINT_COOKIE}=`))
    .map((entry) => {
      const index = entry.indexOf("=");

      return {
        httpOnly: true,
        name: entry.slice(0, index),
        secure: true,
        url: origin,
        value: entry.slice(index + 1),
      };
    });

  await page
    .context()
    .addCookies([
      ...cookies,
      { name: SESSION_HINT_COOKIE, secure: true, url: origin, value: SESSION_HINT },
    ]);

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());

    if (url.origin !== origin || request.method() !== "GET") {
      await route.abort();
      return;
    }

    const headers = await request.allHeaders();

    const response = await route.fetch({
      headers: { ...headers, host, "x-forwarded-proto": "https" },
      maxRedirects: 0,
      url: baseURL + url.pathname + url.search,
    });

    await route.fulfill({ response });
  });

  return origin;
}

for (const custom of [false, true]) {
  test.describe(custom ? "custom domain" : "company subdomain", () => {
    let account: Account;
    let host: string;
    let cookie: string;

    test.beforeAll(async () => {
      account = await siteAccount();
      host = custom ? account.site.hostname : account.subdomain;
      cookie = custom ? `${SITE_COOKIE}=${await siteToken(account)}` : account.cookies;
    });

    test("recognizes just this company's goals", async ({ page, baseURL }) => {
      const origin = await openSite({ baseURL: baseURL ?? "", cookie, host, page });
      const result = await page.goto(`${origin}/api/learner/summary`);
      const summary = await result?.text();

      expect(result?.status()).toBe(200);
      expect(summary).toContain(account.ids.goalId);
      expect(summary).toContain(CURRENT);
      expect(summary).not.toContain(ELSEWHERE);
      expect(summary).not.toContain(PERSONAL);
    });

    routes.forEach((route) => {
      test(`scopes /${route}`, async ({ page, baseURL }) => {
        const origin = await openSite({ baseURL: baseURL ?? "", cookie, host, page });
        const path = fill(route, account.ids);
        const response = await page.goto(`${origin}/${path}`, { waitUntil: "domcontentloaded" });

        expect(response?.status()).toBeLessThan(500);

        const html = await response?.text();

        expect(html).not.toContain(ELSEWHERE);
        expect(html).not.toContain(PERSONAL);
        await expect(page.locator("body")).not.toContainText(ELSEWHERE);
        await expect(page.locator("body")).not.toContainText(PERSONAL);

        if (route === "today") {
          await expect(page.getByText(CURRENT, { exact: false }).first()).toBeVisible();
        }
      });
    });

    test("rejects deep links to the account's other goals", async ({ request, baseURL }) => {
      const bodies = await Promise.all(
        account.outside.flatMap((goalId) =>
          ["explain", "start"].map(async (route) => {
            const response = await request.get(`${baseURL}/${route}/${goalId}`, {
              headers: { cookie, host },
              maxRedirects: 0,
            });

            expect(response.status()).toBeLessThan(500);

            return response.text();
          }),
        ),
      );

      expect(bodies.join("")).not.toContain(ELSEWHERE);
      expect(bodies.join("")).not.toContain(PERSONAL);
    });
  });
}

test("keeps dotted and encoded paths on the requesting host", async ({ request, baseURL }) => {
  const { subdomain, otherHost } = await siteAccount();

  const responses = await Promise.all(
    [
      `/${otherHost}/en`,
      `/${otherHost}%2Fen`,
      `/${otherHost.replaceAll(".", "%2E")}/en`,
      `/${otherHost}/en/today`,
    ].map((path) => request.get(baseURL + path, { headers: { host: subdomain }, maxRedirects: 0 })),
  );

  const bodies = await Promise.all(responses.map((response) => response.text()));

  expect(bodies.join("")).not.toContain("River School");
});

test("refuses an expired domain's cookie and an unknown host", async ({ request, baseURL }) => {
  const account = await siteAccount();
  const host = account.site.hostname;
  const cookie = `${SITE_COOKIE}=${await siteToken(account)}`;

  const read = async (hostname: string) =>
    request.get(`${baseURL}/api/auth/get-session`, { headers: { cookie, host: hostname } });

  const active = await read(host);

  expect(await active.text()).toContain(account.userId);

  await prisma.brandDomain.delete({ where: { id: account.site.domainId } });
  const removed = await read(host);
  const unknown = await read("unknown.example");

  expect(removed.status()).toBe(404);
  expect(unknown.status()).toBe(404);
});

test("binds a custom sign-in to the browser that started it", async ({ request, baseURL }) => {
  const { cookies, site, userId } = await siteAccount();
  const host = site.hostname;
  const login = await request.get(`${baseURL}/login`, { headers: { host }, maxRedirects: 0 });
  const destination = new URL(login.headers().location ?? "");
  const state = destination.searchParams.get("state");
  const challenge = destination.searchParams.get("challenge");

  const cookie = login
    .headersArray()
    .find(
      (entry) =>
        entry.name.toLowerCase() === "set-cookie" && entry.value.startsWith("__Host-zoonk-login="),
    )
    ?.value.split(";")[0];

  if (!state || !challenge || !cookie) {
    throw new Error("Missing browser sign-in state");
  }

  const code = await authorizeSite({
    challenge,
    headers: new Headers({ cookie: cookies }),
    site,
    state,
  });

  if (!code) {
    throw new Error("Missing authorization code");
  }

  const callback = `${baseURL}/auth/callback?${new URLSearchParams({ code, state })}`;
  const stolen = await request.get(callback, { headers: { host }, maxRedirects: 0 });

  expect(stolen.status()).toBe(400);

  const response = await request.get(callback, { headers: { cookie, host }, maxRedirects: 0 });

  const session = response
    .headersArray()
    .find((entry) => entry.value.startsWith(`${SITE_COOKIE}=`))?.value;

  expect(response.headers().location).toBe(`https://${host}/today`);
  expect(session).toContain("HttpOnly");
  expect(session).toContain("Secure");
  expect(session).not.toContain("Domain=");

  const signedIn = await request.get(`${baseURL}/api/auth/get-session`, {
    headers: { cookie: session?.split(";")[0] ?? "", host },
  });

  expect(await signedIn.text()).toContain(userId);
});
