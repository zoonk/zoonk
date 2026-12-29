import { instant } from "@next/playwright";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";
import { ANSWERED } from "./onboarding-fixtures";
import { openAs } from "./study-flow";
import { createStudySet } from "./study-set";

/**
 * Under `instant()` nothing the server reads at tap time arrives, so a read that drops out of the
 * tab's prefetch leaves Today without the set.
 */
test.describe("Today's instant tab", () => {
  test("a tap on Today shows the learner's set from its prefetch", async ({ browser }) => {
    const { lesson, user } = await createStudySet();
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

      await expect(page.getByRole("link", { name: lesson.title })).toBeVisible();
    });

    await expect(page).toHaveURL(/\/today$/u);
  });

  test("a tap on Today shows a plan waiting for its reveal from its prefetch", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet({
      goal: { details: { answered: [...ANSWERED, "placement"] }, planRevealedAt: null },
    });

    const page = await openAs(browser, user);
    const prefetched = waitForFullPrefetch(page, "/today");

    await page.goto("/level");

    const today = page
      .getByRole("navigation", { name: "Learning tabs" })
      .getByRole("link", { name: /^Today\b/u });

    await expectHydrated(today);
    await prefetched;

    await instant(page, async () => {
      await today.click();

      await expect(
        page.getByRole("heading", { exact: true, name: "Your plan is ready" }),
      ).toBeVisible();

      await expect(page.getByText(lesson.title, { exact: true })).toBeVisible();
    });
  });
});

test.describe("a written lesson's combined start", () => {
  test("paints from its link while start is held, then goes back to Today when its stop is over", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet();
    const page = await openAs(browser, user);
    const sent: string[] = [];
    const release = Promise.withResolvers<null>();

    await page.route("**/api/library/lessons/*/starts", async (route) => {
      sent.push(route.request().postData() ?? "");
      await release.promise;

      await route.fulfill({ json: { opening: { kind: "today" }, status: "opened" } });
    });

    const prefetched = waitForFullPrefetch(page, `/learn/${lesson.id}`);
    await page.goto("/today");
    const row = page.getByRole("link", { name: lesson.title });
    await expectHydrated(row);

    await expect(row).toHaveAccessibleName(/, counts toward a mission$/u);

    await prefetched;

    await instant(page, async () => {
      await row.click();

      await expect(page.getByText('What does the electron "cloud" show?')).toBeVisible();
    });

    await expect.poll(() => sent.length).toBe(1);
    expect(JSON.parse(sent[0] ?? "{}")).toMatchObject({ stop: { stopKey: expect.any(String) } });

    release.resolve(null);

    await expect(page).toHaveURL(/\/today$/u);

    await page.context().close();
  });
});
