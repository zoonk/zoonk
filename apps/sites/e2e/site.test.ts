import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { authorizeSite } from "@zoonk/auth/site-login";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { prisma } from "@zoonk/db";
import { listGoalIds, listTaughtIds, personaAccount } from "./persona-account";
import { type Account, CURRENT, ELSEWHERE, PERSONAL, siteAccount, siteToken } from "./site-account";
import { expect, test } from "./test";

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

    test("recognizes just this company's goals", async ({ page, visitSite }) => {
      const origin = await visitSite({ cookie, host });
      const result = await page.goto(`${origin}/api/learner/summary`);
      const summary = await result?.text();

      expect(result?.status()).toBe(200);
      expect(summary).toContain(account.ids.goalId);
      expect(summary).toContain(CURRENT);
      expect(summary).not.toContain(ELSEWHERE);
      expect(summary).not.toContain(PERSONAL);
    });

    test("signs the page's own API calls in, and tells the page nothing of the session", async ({
      page,
      visitSite,
    }) => {
      const origin = await visitSite({ cookie, host });
      await page.goto(`${origin}/today`);

      const { body, headers, status } = await page.evaluate(async () => {
        const response = await fetch("/v1/me/summary");

        return {
          body: await response.text(),
          headers: JSON.stringify([...response.headers]),
          status: response.status,
        };
      });

      expect(status).toBe(200);
      expect(body).toContain(account.ids.goalId);

      const secrets = cookie.split("; ").flatMap((entry) => {
        const value = entry.slice(entry.indexOf("=") + 1);
        return value.length > "true".length ? [value, decodeURIComponent(value)] : [];
      });

      expect(secrets.length).toBeGreaterThan(0);
      expect(secrets.filter((secret) => (headers + body).includes(secret))).toStrictEqual([]);
    });

    routes.forEach((route) => {
      test(`scopes /${route}`, async ({ baseURL, page, request, visitSite }) => {
        const origin = await visitSite({ cookie, host });
        const path = fill(route, account.ids);

        // Everything the server sends, a screen the page then leaves included.
        const sent = await request.get(`${baseURL}/${path}`, {
          headers: { cookie, host },
          maxRedirects: 0,
        });

        const html = await sent.text();

        expect(sent.status()).toBeLessThan(500);
        expect(html).not.toContain(ELSEWHERE);
        expect(html).not.toContain(PERSONAL);

        await page.goto(`${origin}/${path}`);

        await expect(page.locator("body")).not.toContainText(ELSEWHERE);
        await expect(page.locator("body")).not.toContainText(PERSONAL);

        if (route === "today") {
          await expect(page.getByRole("heading", { name: account.planTitle })).toBeVisible();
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

for (const { persona, state } of [
  { persona: "exam", state: "mock-ready" },
  { persona: "language", state: "call-result" },
] as const) {
  test(`draws every page of a company's ${persona} goal`, async ({ context, visitSite }) => {
    // Every page of the app, each in its own tab: a page that sends people on never cuts the next one short.
    test.slow();

    const { cookies, goalId, subdomain } = await personaAccount({ onSite: true, persona, state });
    const [made, taught] = await Promise.all([listGoalIds(goalId), listTaughtIds(goalId)]);
    const origin = await visitSite({ cookie: cookies, host: subdomain });

    const ids = Object.fromEntries(
      Object.entries({ ...taught, ...made }).map(([name, [first]]) => [name, first]),
    );

    const failures: string[] = [];

    for (const route of routes) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One page after another.
      const page = await context.newPage();
      page.on("pageerror", (error) => failures.push(`${route} ${error.message}`));

      // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
      await page.goto(`${origin}/${fill(route, ids)}`);

      // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
      if (await page.getByText("This page didn’t load").count()) {
        failures.push(`${route} drew its error`);
      }

      // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
      await page.close();
    }

    expect(failures).toStrictEqual([]);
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

test("binds a custom sign-in to the browser that started it", async ({
  playwright,
  request,
  baseURL,
}) => {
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

  // `request` keeps the sign-in's cookie, so the thief gets a browser of their own.
  const thief = await playwright.request.newContext();
  const stolen = await thief.get(callback, { headers: { host }, maxRedirects: 0 });

  expect(
    new URL(stolen.headers().location ?? "", `https://${host}`).searchParams.has("error"),
  ).toBe(true);

  expect(stolen.headersArray().some(({ value }) => value.startsWith(`${SITE_COOKIE}=`))).toBe(
    false,
  );

  await thief.dispose();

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
