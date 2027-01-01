import { getSessionCookieName } from "@zoonk/auth/cookies";
import { expectEnds } from "@zoonk/e2e/addresses";
import { test } from "./fixtures";

const SESSION = `${getSessionCookieName({ secure: false })}=token`;
const PORTUGUESE = "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7";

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
