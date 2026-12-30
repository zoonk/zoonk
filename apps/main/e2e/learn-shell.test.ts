import { type Page } from "@playwright/test";
import { db } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";

async function createTwoGoalLearner() {
  const user = await createE2EUser(getBaseURL());

  const [first, second] = await Promise.all([
    goalFixture({ title: "Bake sourdough bread", userId: user.id }),
    goalFixture({ title: "Learn to cook", userId: user.id }),
  ]);

  await Promise.all([
    planFixture({ goalId: first.id }),
    planFixture({ goalId: second.id }),
    learningProfileFixture({ activeGoalId: first.id, userId: user.id }),
  ]);

  return { first, second, user };
}

/** A word only the code of a learner's tabs, goals and account has, since a build names its files itself. */
const LEARNER_BARS_CODE = "data-onboarding-bar";

/** Refuses the file with a learner's bars, as a dropped connection does, until `letThrough`. */
async function refuseLearnerBars(page: Page) {
  const state = { isRefusing: true, refused: 0 };

  await page.route(/\/_next\/static\/chunks\/.+\.js/u, async (route) => {
    const response = await route.fetch();
    const body = await response.text();

    if (state.isRefusing && body.includes(LEARNER_BARS_CODE)) {
      state.refused += 1;
      await route.abort();
      return;
    }

    await route.fulfill({ body, response });
  });

  return {
    letThrough: () => {
      state.isRefusing = false;
    },
    refused: () => state.refused,
  };
}

async function readActiveGoalId(userId: string) {
  const profile = await db.query.userLearningProfiles.findFirst({ where: { userId } });
  return profile?.activeGoalId;
}

test.describe("Learning tabs frame", () => {
  test("the goal switcher switches the goal, and every tab follows", async ({ browser }) => {
    const { second, user } = await createTwoGoalLearner();
    const page = await openAs(browser, user);

    await page.goto("/learn");

    const switchGoal = page.getByRole("button", { name: /^Bake sourdough bread.*Switch goal$/u });
    await switchGoal.click();
    await page.getByRole("menuitemradio", { name: "Learn to cook" }).click();

    await expect(page.getByRole("button", { name: /^Learn to cook.*Switch goal$/u })).toBeVisible();

    await expect.poll(() => readActiveGoalId(user.id)).toBe(second.id);

    await page.getByRole("link", { exact: true, name: "Zu" }).click();

    await expect(page).toHaveURL(/\/buddy$/u);

    await expect(page.getByRole("button", { name: /^Learn to cook.*Switch goal$/u })).toBeVisible();

    await page.context().close();
  });

  test("the bars stay while their code can't load, and work once it can", async ({ browser }) => {
    const { user } = await createTwoGoalLearner();
    const page = await openAs(browser, user);
    const bars = await refuseLearnerBars(page);

    await page.goto("/learn");

    await expect.poll(bars.refused).toBeGreaterThan(0);

    await page.getByRole("link", { exact: true, name: "Zu" }).click();

    await expect(page).toHaveURL(/\/buddy$/u);

    const refusedBefore = bars.refused();

    await expect.poll(bars.refused).toBeGreaterThan(refusedBefore);

    await page.evaluate(() => {
      document.documentElement.dataset.samePage = "";
    });

    bars.letThrough();

    await expect(async () => {
      await page.getByRole("button", { name: /^Bake sourdough bread.*Switch goal$/u }).click();

      await expect(page.getByRole("menuitemradio", { name: "Learn to cook" })).toBeVisible({
        timeout: 1000,
      });
    }).toPass();

    await expect(page.locator("html[data-same-page]")).toBeAttached();

    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.context().close();
  });

  test("a public page's bar switches the learner's goal", async ({ browser }) => {
    const { second, user } = await createTwoGoalLearner();
    const page = await openAs(browser, user);

    await page.goto("/pricing");

    await page.getByRole("button", { name: /^Bake sourdough bread.*Switch goal$/u }).click();
    await page.getByRole("menuitemradio", { name: "Learn to cook" }).click();

    await expect(page.getByRole("button", { name: /^Learn to cook.*Switch goal$/u })).toBeVisible();
    await expect.poll(() => readActiveGoalId(user.id)).toBe(second.id);

    await page.context().close();
  });
});
