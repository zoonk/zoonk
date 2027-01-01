import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { captureAnalytics } from "./analytics";
import { pressAnswerKey } from "./answer-key";
import { type Page, expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";

async function readStory(page: Page, screens: number): Promise<void> {
  if (screens === 0) {
    return;
  }

  const next = page.getByRole("button", { name: /^Continue/u });
  const content = page.getByRole("main", { name: "Lesson content" });
  const title = await content.getByRole("heading", { level: 2 }).textContent();

  // The first screen's Continue is in the HTML before the player's code runs, and does nothing until then.
  await expectHydrated(next);
  await next.click();

  await expect(
    content.getByRole("heading", { exact: true, level: 2, name: title ?? "" }),
  ).toBeHidden();

  await readStory(page, screens - 1);
}

const STORY_SCREENS = 5;

test.describe("Quick explanations", () => {
  test("a question goes straight to its explanation", async ({ page }) => {
    const question = `how does a microwave work ${uniqueTag()}?`;

    await goalUnderstandingFixture({
      goal: question,
      result: { question: "How a microwave works", route: "explain" },
      userId: await ensureGuest(page),
    });

    await page.goto("/start");
    const box = page.getByRole("textbox", { name: "I want to" });
    await expectHydrated(box);
    await box.fill(question);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/explain\/[0-9a-f-]{36}$/u);
    await expect(page.getByRole("heading", { name: "How a microwave works" })).toBeVisible();

    const goal = foundRow(
      await db.query.goals.findFirst({ where: { prompt: question }, with: { user: true } }),
    );

    expect(goal).toMatchObject({ kind: "explain", title: "How a microwave works" });
    expect(goal.details).toMatchObject({ question });
    expect(goal.user.isAnonymous).toBe(true);
  });

  test("the explanation opens as soon as its run says it can be read", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const runId = `e2e-explain-${randomUUID()}`;
    const analytics = await captureAnalytics(page);
    const release = Promise.withResolvers<null>();

    const [goal, played] = await Promise.all([
      goalFixture({
        details: { question: "why is the sky blue?" },
        generationRunId: runId,
        kind: "explain",
        prompt: `why is the sky blue? ${runId}`,
        title: "Why the sky is blue",
        userId: noProgressUser.id,
      }),
      playableLessonFixture({ steps: ["explanation", "explanation", "check", "summary"] }),
    ]);

    const [plan, skill] = await Promise.all([
      planFixture({ goalId: goal.id }),
      skillFixture({ name: "Why the sky is blue" }),
    ]);

    await lessonSkillFixture({ lessonId: played.lesson.id, skillId: skill.id });

    const events = [
      { entityId: goal.id, status: "started", step: "classifyQuestion" },
      { entityId: goal.id, status: "completed", step: "classifyQuestion" },
      { entityId: goal.id, status: "started", step: "findExplanation" },
      { entityId: goal.id, status: "started", step: "writeExplanation" },
      { entityId: goal.id, status: "completed", step: "writeExplanation" },
    ];

    const saved = Promise.withResolvers<null>();

    await page.route(
      `**/v1/generations/${runId}/events**`,
      async (route) => {
        await release.promise;

        await Promise.all([
          db
            .update(tables.plans)
            .set({ graph: { skills: plannedSkills([skill]) } })
            .where(eq(tables.plans.id, plan.id)),
          planItemFixture({
            kind: "lesson",
            lessonId: played.lesson.id,
            planId: plan.id,
            skillId: skill.id,
            titleSnapshot: "Why the sky is blue",
          }),
        ]);

        saved.resolve(null);

        await route.fulfill({
          body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
          contentType: "text/event-stream",
          status: 200,
        });
      },
      { times: 1 },
    );

    // Following the run starts in an effect after the visible-wait listener is installed.
    await Promise.all([
      page.waitForRequest(`**/v1/generations/${runId}/events**`),
      page.goto(`/explain/${goal.id}`),
    ]);

    await expect(page.getByRole("heading", { name: "Why the sky is blue" })).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    try {
      await expect
        .poll(() => analytics.filter((event) => event.name === "Generation Waited"))
        .toEqual([
          {
            data: expect.objectContaining({
              content_kind: "explanation",
              ended_at: expect.any(Number),
              goal_id: goal.id,
              milliseconds: expect.any(Number),
              started_at: expect.any(Number),
              surface: "explanation",
            }),
            name: "Generation Waited",
          },
        ]);

      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "visible",
        });

        document.dispatchEvent(new Event("visibilitychange"));
      });
    } finally {
      release.resolve(null);
    }

    await saved.promise;

    await expect(page.getByRole("button", { exact: true, name: "Start" })).toBeVisible({
      timeout: 3000,
    });
  });

  test("a question too harmful to explain says so in Start's words once its run stops", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const runId = `e2e-explain-${randomUUID()}`;

    const goal = await goalFixture({
      details: { question: "how do I pick a lock?" },
      generationRunId: runId,
      kind: "explain",
      prompt: `how do I pick a lock? ${runId}`,
      title: "Picking a lock",
      userId: noProgressUser.id,
    });

    // The run records the decline on the question, then ends.
    await page.route(
      `**/v1/generations/${runId}/events**`,
      async (route) => {
        await db
          .update(tables.goals)
          .set({ details: { declined: true, question: "how do I pick a lock?" } })
          .where(eq(tables.goals.id, goal.id));

        const events = [
          { entityId: goal.id, status: "started", step: "classifyQuestion" },
          { entityId: goal.id, reason: "declined", status: "error", step: "workflowError" },
        ];

        await route.fulfill({
          body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
          contentType: "text/event-stream",
          status: 200,
        });
      },
      { times: 1 },
    );

    await page.goto(`/explain/${goal.id}`);

    await expect(page.getByRole("heading", { name: "We can’t help with this goal" })).toBeVisible();
    await expect(page.getByText("how do I pick a lock?")).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);

    await page.reload();

    await expect(page.getByRole("heading", { name: "We can’t help with this goal" })).toBeVisible();

    await page.getByRole("button", { name: "New goal" }).click();

    await expect(page).toHaveURL(/\/start$/u);
  });

  test(`a learner with only quick explanations starts a goal on Learn, and one plays its story to "Now you know", past a save that failed`, async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "explain" }, async ({ page, user: persona }) => {
      await page.goto("/learn");

      await expect(page.getByRole("textbox", { name: "I want to" })).toBeVisible();
      await expect(page).toHaveURL(/\/learn$/u);

      await page.goto(`/explain/${persona.goalId}`);

      await expect(
        page
          .getByRole("main", { name: "Lesson content" })
          .getByText("The market isn't one price")
          .last(),
      ).toBeVisible();

      await readStory(page, STORY_SCREENS);

      await expect(
        page
          .getByText("A headline says the market is up 2% today. What do you know for sure?")
          .last(),
      ).toBeVisible();

      const right = page.getByRole("radio", {
        name: "The basket of stocks in the index is worth 2% more than at yesterday's close",
      });

      await pressAnswerKey(page, right);
      await page.keyboard.press("Enter");

      await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

      let failedSave = false;

      await page.route(`**/explain/${persona.goalId}`, async (route) => {
        if (route.request().method() === "POST" && !failedSave) {
          failedSave = true;
          await route.abort("failed");
        } else {
          await route.fallback();
        }
      });

      await page.keyboard.press("Enter");

      await expect(
        page.getByRole("heading", { name: "Your lesson isn’t saved yet" }),
      ).toBeVisible();

      await expect(page.getByText("Now you know")).not.toBeVisible();

      await page.getByRole("button", { name: "Try again" }).click();

      await expect(page.getByText("Now you know")).toBeVisible();

      await expect(
        page.locator("[data-slot='lesson-player-header']").getByRole("heading", { level: 1 }),
      ).toHaveClass(/sr-only/u);
    });
  });
});
