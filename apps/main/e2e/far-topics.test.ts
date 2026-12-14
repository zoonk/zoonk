import { instant } from "@next/playwright";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { type Page, expect, test } from "./fixtures";
import { waitForFullPrefetch } from "./full-prefetch";
import { openAs } from "./study-flow";

const GENERATIONS_URL = "**/v1/goals/*/skills/*/outline/generations";
const OUTLINE_URL = /\/v1\/goals\/[^/]+\/skills\/[^/]+\/outline$/u;

async function createLearner() {
  const user = await createE2EUser(getBaseURL());
  const suffix = uniqueTag(6);

  const [goal, course, chapter, now, far] = await Promise.all([
    goalFixture({ timezone: "UTC", title: `Learn statistics ${suffix}`, userId: user.id }),
    courseFixture({ language: "en", title: `Statistics ${suffix}` }),
    libraryChapterFixture({ title: "Reading charts" }),
    skillFixture({ name: `Read a bar chart ${suffix}` }),
    skillFixture({ level: "beginner", name: `Compare two means ${suffix}` }),
  ]);

  const [plan] = await Promise.all([
    planFixture({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Statistics basics" }],
        skills: [
          { area: "Charts", size: 2, skill: now },
          { area: "Inference", size: 30, skill: far },
        ].map(({ area, size, skill }) => ({
          area,
          courseIds: [course.id],
          lessons: size,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
      phases: [{ name: "Statistics basics" }],
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  await Promise.all([
    planItemFixture({ chapterId: chapter.id, planId: plan.id, position: 0, skillId: now.id }),
    planItemFixture({ lessons: 12, planId: plan.id, position: 2, skillId: far.id }),
  ]);

  return { far, user };
}

async function stubOutline(page: Page) {
  const outline = { requested: 0 };

  await page.route(GENERATIONS_URL, async (route) => {
    outline.requested += 1;
    await route.fulfill({ json: { generationId: "run-1", status: "writing" }, status: 202 });
  });

  await page.route(OUTLINE_URL, (route) =>
    route.fulfill({
      json: { chapters: [], status: outline.requested > 0 ? "writing" : "available" },
      status: 200,
    }),
  );

  return outline;
}

test.describe("Far topics", () => {
  test("the prefetched plan opens the chosen subject with its own topics", async ({ browser }) => {
    const { far, user } = await createLearner();
    const page = await openAs(browser, user);

    const prefetched = Promise.all([
      waitForFullPrefetch(page, "/plan/charts"),
      waitForFullPrefetch(page, "/plan/inference"),
    ]);

    await page.goto("/plan");
    const inference = page.getByRole("link", { name: /^Inference\b/u });
    await expectHydrated(inference);
    await prefetched;

    await instant(page, async () => {
      await inference.click();

      await expect(page.getByRole("button", { name: new RegExp(far.name, "u") })).toBeVisible();
    });

    await expect(page).toHaveURL(/\/plan\/inference$/u);

    await page.context().close();
  });

  test("retrying a read writes nothing until the learner asks for the lessons", async ({
    browser,
  }) => {
    const { far, user } = await createLearner();
    const page = await openAs(browser, user);
    const outline = await stubOutline(page);

    await page.route(OUTLINE_URL, (route) => route.abort(), { times: 1 });
    await page.goto("/plan/inference");

    await page.getByRole("button", { name: new RegExp(far.name, "u") }).click();
    const sheet = page.getByRole("dialog", { name: far.name });
    const see = sheet.getByRole("button", { name: "Get them ready" });

    await sheet.getByRole("button", { name: "Try again" }).click();

    await expect(see).toBeVisible();
    expect(outline.requested).toBe(0);

    await see.click();
    const preparing = sheet.getByRole("status").filter({ hasText: /Getting your lessons ready/u });

    await expect(preparing).toBeVisible();
    expect(outline.requested).toBe(1);

    await page.context().close();
  });
});
