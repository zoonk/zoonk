import { instant } from "@next/playwright";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { type Page, expect, test } from "./fixtures";
import { ANSWERED } from "./onboarding-fixtures";
import { openAs } from "./study-flow";
import { createStudySet, findLearnCover, findLearnStart } from "./study-set";

/** Opens a page and waits until a tap on its Learn tab needs nothing more from the server. */
async function openWithLearnReady(page: Page, path: string) {
  const prefetched = waitForFullPrefetch(page, "/learn");
  await page.goto(path);

  const learn = page
    .getByRole("navigation", { name: "Learning tabs" })
    .getByRole("link", { name: /^Learn\b/u });

  // A tap before hydration would load the page as a document, which the lock stops at its shell.
  await expectHydrated(learn);
  await prefetched;
  return learn;
}

/**
 * Under `instant()` nothing the server reads at tap time arrives, so a read that drops out of the
 * tab's prefetch leaves Learn without the stage.
 */
test.describe("Learn's instant tab", () => {
  test("a tap on Learn shows the learner's stage from its prefetch", async ({ browser }) => {
    const { lesson, user } = await createStudySet();
    const page = await openAs(browser, user);
    const learn = await openWithLearnReady(page, "/plan");

    await instant(page, async () => {
      await learn.click();

      await expect(findLearnCover(page, lesson.title)).toBeVisible();
    });

    await expect(page).toHaveURL(/\/learn$/u);
  });

  test("a stage tapped on the road opens on the page, and Back returns to the learner's own", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet();
    const page = await openAs(browser, user);
    await page.goto("/learn");

    const road = page.getByRole("navigation", { name: "Stages" });
    const second = road.getByRole("link", { name: /^Stage 2\b/u });

    await expectHydrated(second);

    const read = page.waitForResponse(/\/v1\/goals\/[^/]+\/stages\/\d+/u);
    await second.hover();
    await read;
    await second.click();

    const back = page.getByRole("link", { name: "Back to Stage 1" });

    await expect(second).toHaveAttribute("aria-current", "page");
    await expect(back).toBeVisible();
    await expect(page.locator("[data-slot=stage-lessons] a").first()).toBeVisible();
    await expect(findLearnStart(page)).toHaveCount(0);

    // The server draws the same stage on a hard load.
    await page.reload();

    await expect(back).toBeVisible();

    await page.goBack();

    await expect(findLearnCover(page, lesson.title)).toBeVisible();
  });

  test("a tap on Learn shows a plan waiting for its reveal from its prefetch", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet({
      goal: { details: { answered: [...ANSWERED, "placement"] }, planRevealedAt: null },
    });

    const page = await openAs(browser, user);
    const learn = await openWithLearnReady(page, "/level");

    await instant(page, async () => {
      await learn.click();

      await expect(
        page.getByRole("heading", { exact: true, name: "Your plan is ready" }),
      ).toBeVisible();

      await expect(page.getByText(lesson.title, { exact: true })).toBeVisible();
    });
  });
});

test.describe("a written lesson's combined start", () => {
  test("paints from its link while start is held, then goes back to Learn when its stop is over", async ({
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
    await page.goto("/learn");
    const start = findLearnStart(page);
    await expectHydrated(start);

    await prefetched;

    await instant(page, async () => {
      await start.click();

      await expect(page.getByText('What does the electron "cloud" show?')).toBeVisible();
    });

    await expect.poll(() => sent.length).toBe(1);
    expect(JSON.parse(sent[0] ?? "{}")).toMatchObject({ stop: { stopKey: expect.any(String) } });

    release.resolve(null);

    await expect(page).toHaveURL(/\/learn$/u);

    await page.context().close();
  });
});
