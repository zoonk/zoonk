import { getSessionCookieName } from "@zoonk/auth/cookies";
import { LANGUAGE_VISITS, MISSING_VISITS, PORTUGUESE, expectEnds } from "@zoonk/e2e/addresses";
import { test } from "./fixtures";

const SESSION = `${getSessionCookieName({ secure: false })}=token`;

test.describe("an address", () => {
  test("opens in the reader's language when it names none", async ({ request }) => {
    await expectEnds(request, LANGUAGE_VISITS);
  });

  test("of the home page leads whoever has a session straight to Learn", async ({ request }) => {
    await expectEnds(request, [
      { browser: "en-US", cookie: SESSION, ends: "to /learn", path: "/" },
      { browser: PORTUGUESE, cookie: SESSION, ends: "to /pt/learn?goal=1", path: "/?goal=1" },
      { browser: PORTUGUESE, cookie: SESSION, ends: "to /en/learn", path: "/en" },
    ]);
  });

  test("that leads nowhere says so in its language", async ({ request }) => {
    await expectEnds(request, MISSING_VISITS);
  });
});
