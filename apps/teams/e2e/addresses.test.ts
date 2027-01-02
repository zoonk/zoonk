import { getSessionCookieName } from "@zoonk/auth/cookies";
import { LANGUAGE_VISITS, MISSING_VISITS, PORTUGUESE, expectEnds } from "@zoonk/e2e/addresses";
import { expect, test } from "@zoonk/e2e/fixtures";

const SESSION = `${getSessionCookieName({ secure: false })}=token`;

test.describe("an address", () => {
  test("opens in the reader's language when it names none", async ({ request }) => {
    await expectEnds(request, [
      ...LANGUAGE_VISITS,
      {
        browser: "de-DE",
        ends: "to /en/required/br-harassment",
        path: "/de/required/br-harassment",
      },
    ]);
  });

  test("of the home page leads whoever has a session to their company", async ({ request }) => {
    await expectEnds(request, [
      { browser: "en-US", cookie: SESSION, ends: "to /c", path: "/" },
      { browser: PORTUGUESE, cookie: SESSION, ends: "to /pt/c", path: "/" },
      { browser: PORTUGUESE, cookie: SESSION, ends: "to /en/c", path: "/en" },
    ]);
  });

  test("that leads nowhere says so in its language", async ({ request }) => {
    await expectEnds(request, MISSING_VISITS);
  });
});

test("a company's page asks a signed-out visitor to log in, at its own address", async ({
  request,
}) => {
  const response = await request.get("/pt/c/finch/people?team=1", { maxRedirects: 0 });

  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("Entre para continuar");
});

test("crawlers stay off what's drawn for each visit, and on everything public", async ({
  request,
}) => {
  const rules = await (await request.get("/robots.txt")).text();
  const closed = [...rules.matchAll(/^Disallow: (?<path>.+)$/gmu)].map((rule) => rule.groups?.path);

  expect(closed).toContain("/pt/start?");

  const sitemap = await (await request.get("/sitemap.xml")).text();

  const pages = [...sitemap.matchAll(/<loc>(?<url>[^<]+)<\/loc>/gu)].map(
    ({ groups }) => new URL(groups?.url ?? "").pathname,
  );

  expect(pages).toContain("/courses");

  expect(pages.filter((page) => closed.some((path) => page.startsWith(path ?? "")))).toStrictEqual(
    [],
  );
});
