import { type APIRequestContext } from "@playwright/test";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { expect, test } from "./fixtures";

const SESSION = `${getSessionCookieName({ secure: false })}=token`;
const PORTUGUESE = "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7";

type Visit = { browser: string; cookie?: string; ends: string; path: string };

/** Where an address sends this visitor, or the status and language of the page it opens. */
async function visit(request: APIRequestContext, { browser, cookie, path }: Visit) {
  const response = await request.get(path, {
    headers: { "accept-language": browser, ...(cookie && { cookie }) },
    maxRedirects: 0,
  });

  if (response.status() === 307) {
    const { pathname, search } = new URL(response.headers().location ?? "", "http://x");
    return `to ${pathname}${search}`;
  }

  const html = await response.text();
  return `${response.status()} ${/<html[^>]* lang="(?<lang>[^"]*)"/u.exec(html)?.groups?.lang}`;
}

async function expectEnds(request: APIRequestContext, visits: Visit[]) {
  const ends = await Promise.all(visits.map((item) => visit(request, item)));

  expect(ends).toStrictEqual(visits.map((item) => item.ends));
}

test.describe("an address", () => {
  test("opens in the reader's language when it names none", async ({ request }) => {
    await expectEnds(request, [
      { browser: PORTUGUESE, ends: "to /pt", path: "/" },
      { browser: "nl-NL,nl;q=0.9,de;q=0.8", ends: "to /de/terms?from=ad", path: "/terms?from=ad" },
      { browser: PORTUGUESE, cookie: "ZOONK_LOCALE=de", ends: "to /de/terms", path: "/terms" },
      { browser: PORTUGUESE, cookie: "ZOONK_LOCALE=en", ends: "200 en", path: "/terms" },
      { browser: "en-US,en;q=0.9,pt;q=0.8", ends: "200 en", path: "/terms" },
      { browser: PORTUGUESE, ends: "200 en", path: "/en/terms" },
      { browser: "de-DE", ends: "200 pt", path: "/pt/terms" },
    ]);
  });

  test("of the home page leads whoever has a session straight to Learn", async ({ request }) => {
    await expectEnds(request, [
      { browser: "en-US", cookie: SESSION, ends: "to /learn", path: "/" },
      { browser: PORTUGUESE, cookie: SESSION, ends: "to /pt/learn?goal=1", path: "/?goal=1" },
      { browser: PORTUGUESE, cookie: SESSION, ends: "to /en/learn", path: "/en" },
    ]);
  });

  test("that leads nowhere says so in its language", async ({ request }) => {
    await expectEnds(request, [
      { browser: "en-US", ends: "404 pt", path: "/pt/nada-por-aqui" },
      { browser: "en-US", ends: "404 en", path: "/nothing-here" },
      { browser: PORTUGUESE, ends: "404 en", path: "/wp-login.php" },
    ]);
  });
});
