import { instant } from "@next/playwright";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";
import { waitForFullPrefetch } from "./full-prefetch";
import { createStudyDay, openAs } from "./study-day";

/**
 * Under `instant()` nothing the server reads at tap time arrives, so a read that drops out of the
 * tab's prefetch leaves Today without the day.
 */
test.describe("Today's instant tab", () => {
  test("a tap on Today shows the learner's day from its prefetch", async ({ browser }) => {
    const { user } = await createStudyDay();
    const page = await openAs(browser, user);
    const prefetched = waitForFullPrefetch(page, "/today");

    await page.goto("/plan");

    const today = page
      .getByRole("navigation", { name: "Learning tabs" })
      .getByRole("link", { name: /^Today\b/u });

    // A tap before hydration would load the page as a document, which the lock stops at its shell.
    await expectHydrated(today);
    await prefetched;

    await instant(page, async () => {
      await today.click();

      await expect(page.getByRole("button", { name: /^Start/u })).toBeVisible();
    });

    await expect(page).toHaveURL(/\/today$/u);
  });
});

test.describe("a written lesson's combined start", () => {
  test("paints from its link while start is held, then replaces an alternative opening", async ({
    browser,
  }) => {
    const { lesson, session, user } = await createStudyDay({ reviewDone: true });
    const page = await openAs(browser, user);
    const sent: string[] = [];
    const release = Promise.withResolvers<null>();

    await page.route("**/api/library/lessons/*/starts", async (route) => {
      sent.push(route.request().postData() ?? "");
      await release.promise;

      await route.fulfill({
        contentType: "application/json",
        json: {
          opening: { blockId: null, kind: "session", sessionId: session.id },
          status: "opened",
        },
      });
    });

    const prefetched = waitForFullPrefetch(page, `/learn/${lesson.id}`);
    await page.goto("/today");
    const row = page.getByRole("link", { exact: true, name: lesson.title });
    await expectHydrated(row);
    await prefetched;

    await instant(page, async () => {
      await row.click();

      await expect(page.getByText('What does the electron "cloud" show?')).toBeVisible();
    });

    await expect.poll(() => sent.length).toBe(1);
    expect(JSON.parse(sent[0] ?? "{}")).toMatchObject({ opening: { target: { kind: "block" } } });

    release.resolve(null);

    await expect(page).toHaveURL(/\/session\?session=/u);

    await page.goBack();

    await expect(page).toHaveURL(/\/today$/u);

    await page.context().close();
  });
});
