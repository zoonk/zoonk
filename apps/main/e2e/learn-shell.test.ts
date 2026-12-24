import { prisma } from "@zoonk/db";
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

async function readActiveGoalId(userId: string) {
  const profile = await prisma.orm.public.UserLearningProfile.where({ userId }).first();
  return profile?.activeGoalId;
}

test.describe("Learning tabs frame", () => {
  test("the goal switcher switches the goal, and every tab follows", async ({ browser }) => {
    const { second, user } = await createTwoGoalLearner();
    const page = await openAs(browser, user);

    await page.goto("/today");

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
