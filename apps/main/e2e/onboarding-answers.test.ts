import { randomUUID } from "node:crypto";
import { type Route } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { expect, test } from "./fixtures";
import { mapGoalSkills } from "./onboarding-fixtures";

const BEFORE_ABOUT_YOU = ["purpose", "targetDate", "level", "buddy"];

async function createGoalAtAboutYou(userId: string) {
  const goal = await goalFixture({
    dailyMinutes: 30,
    details: { answered: BEFORE_ABOUT_YOU, level: "none" },
    planRevealedAt: null,
    prompt: `learn algebra ${randomUUID()}`,
    title: "Learn algebra",
    userId,
  });

  await mapGoalSkills({ goalId: goal.id });
  return goal;
}

function answersOf(goalId: string) {
  return `**/v1/goals/${goalId}/onboarding/answers`;
}

function readQuestions(userId: string) {
  return prisma.profileAnswer.findMany({
    orderBy: { answeredAt: "asc" },
    select: { outcome: true, question: true },
    where: { userId },
  });
}

test("shows the next question while an answer saves, and saves the answers in the order given", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createGoalAtAboutYou(noProgressUser.id);
  const release = Promise.withResolvers<null>();
  const held: Route[] = [];

  await page.route(answersOf(goal.id), async (route) => {
    if (held.length === 0) {
      held.push(route);
      await release.promise;
    }

    await route.continue();
  });

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  const studies = page.getByRole("heading", { name: "What have you studied?" });

  await expect(studies).toBeFocused();
  await expect.poll(() => held.length).toBe(1);

  // Pressed from the keyboard: a deliberate press on the next question counts at once.
  await page.getByRole("button", { exact: true, name: "Skip" }).press("Enter");

  await expect(page.getByRole("heading", { name: "What do you like to watch?" })).toBeVisible();

  release.resolve(null);

  await expect
    .poll(() => readQuestions(noProgressUser.id))
    .toStrictEqual([
      { outcome: "declined", question: "work" },
      { outcome: "declined", question: "studies" },
    ]);
});

test("a second tap on the button that moved on answers nothing on the next question", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createGoalAtAboutYou(noProgressUser.id);

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Skip" }).dblclick();

  await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();

  await expect
    .poll(() => readQuestions(noProgressUser.id))
    .toStrictEqual([{ outcome: "declined", question: "work" }]);

  await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();
});

test("skipping the role opens the date question while the declined answer saves", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await goalFixture({
    details: { answered: ["purpose", "level"], level: "basic", purpose: "careerChange" },
    planRevealedAt: null,
    userId: noProgressUser.id,
  });

  const release = Promise.withResolvers<null>();
  const held = Promise.withResolvers<null>();

  await page.route(answersOf(goal.id), async (route) => {
    held.resolve(null);
    await release.promise;
    await route.continue();
  });

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "Where are you headed?" })).toBeVisible();

  try {
    await page.getByRole("button", { exact: true, name: "Skip" }).click();
    await held.promise;

    await expect(
      page.getByRole("heading", { name: "Is there a date you're aiming for?" }),
    ).toBeVisible();
  } finally {
    release.resolve(null);
  }

  const readGoal = () => prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

  await expect
    .poll(readGoal)
    .toMatchObject({ details: { answered: ["purpose", "level", "role"] } });

  const saved = await readGoal();

  expect(saved.details).not.toHaveProperty("role");
  expect(saved.details).not.toHaveProperty("targetPosition");
});

test("an answer that doesn't reach the server says so where the learner is, and Try again sends it", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createGoalAtAboutYou(noProgressUser.id);
  let failed = false;

  await page.route(answersOf(goal.id), async (route) => {
    if (!failed) {
      failed = true;
      await route.abort("failed");
      return;
    }

    await route.continue();
  });

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();

  const failure = page.getByRole("alert").filter({ hasText: "That didn't go through." });

  await expect(failure).toBeVisible();

  await failure.getByRole("button", { name: "Try again" }).click();

  await expect(failure).toBeHidden();

  await expect
    .poll(() => readQuestions(noProgressUser.id))
    .toStrictEqual([{ outcome: "declined", question: "work" }]);

  await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();
});

test("a guest whose goal is still being set up gets it back from the start page", async ({
  page,
}) => {
  const userId = await ensureGuest(page);
  const goal = await createGoalAtAboutYou(userId);
  await usageRecordsFixture({ count: 1, kind: "goal", userId });

  await page.goto("/start");

  await expect(page).toHaveURL(new RegExp(`/start/${goal.id}$`, "u"));
  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();
  await expect(page.getByText("Create a free account to start another goal")).toBeHidden();
});
