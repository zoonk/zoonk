import { randomUUID } from "node:crypto";
import { type Page, type Route } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { daysAfterLearnerToday, goalFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { expect, test } from "./fixtures";
import { ANSWERED, createMappedGoal, mapGoalSkills, planReveal } from "./onboarding-fixtures";

const BEFORE_ABOUT_YOU = ["purpose", "level", "buddy"];

async function createGoalAtAboutYou(userId: string) {
  const goal = await goalFixture({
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

test("Finish later between follow-ups keeps the first answer without skipping the second", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const questions = ["Which instrument?", "Which music?"] as const;

  const goal = await goalFixture({
    details: {
      answered: ["purpose", "level"],
      followUps: questions.map((question) => ({ answer: null, question })),
      level: "basic",
      purpose: "deep",
    },
    planRevealedAt: null,
    title: "School band",
    userId: noProgressUser.id,
  });

  await page.goto(`/start/${goal.id}`);
  await page.getByRole("textbox", { name: questions[0] }).fill("Flute");
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(page.getByRole("textbox", { name: questions[1] })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Finish later" }).click();

  await expect(page).toHaveURL(/\/today$/u);

  const reopened = await page.context().newPage();
  await reopened.goto(`/start/${goal.id}`);

  await expect(reopened.getByRole("textbox", { name: questions[0] })).toHaveValue("Flute");

  await reopened.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(reopened.getByRole("textbox", { name: questions[1] })).toHaveValue("");

  await reopened.close();
});

test("Finish later waits for both answers and resumes after them", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createGoalAtAboutYou(noProgressUser.id);
  const release = Promise.withResolvers<null>();
  let held = false;

  await page.route(answersOf(goal.id), async (route) => {
    if (!held) {
      held = true;
      await release.promise;
    }

    await route.continue();
  });

  await page.goto(`/start/${goal.id}`);

  try {
    const skip = page.getByRole("button", { exact: true, name: "Skip" });

    await skip.click();

    await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeFocused();
    await expect.poll(() => held).toBe(true);

    await skip.press("Enter");

    await expect(page.getByRole("heading", { name: "What do you like to watch?" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "More" }).click();
    await page.getByRole("menuitem", { name: "Finish later" }).click();

    await expect(page.getByRole("button", { exact: true, name: "More" })).toHaveAttribute(
      "aria-busy",
      "true",
    );

    await expect(page).toHaveURL(new RegExp(`/start/${goal.id}$`, "u"));
  } finally {
    release.resolve(null);
  }

  await expect(page).toHaveURL(/\/today$/u);

  await expect(readQuestions(noProgressUser.id)).resolves.toStrictEqual([
    { outcome: "declined", question: "work" },
    { outcome: "declined", question: "studies" },
  ]);

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "What do you like to watch?" })).toBeVisible();
  await expect(page.getByRole("button", { exact: true, name: "Skip" })).toBeEnabled();
});

test("skipping the role opens the next question while the declined answer saves", async ({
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

  await expect(page.getByRole("heading", { name: "Change careers" })).toBeVisible();

  try {
    await page.getByRole("button", { exact: true, name: "Skip" }).click();
    await held.promise;

    await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();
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

async function openExamDateQuestion(page: Page, userId: string) {
  const goal = await goalFixture({
    details: { answered: ["level", "buddy"], classTest: true, level: "none" },
    kind: "exam",
    planRevealedAt: null,
    prompt: `pass my algebra test ${randomUUID()}`,
    timezone: "UTC",
    title: "Algebra test",
    userId,
  });

  await mapGoalSkills({ goalId: goal.id });
  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "When is your exam?" })).toBeVisible();

  return goal;
}

test("a school exam goes on without a date from I don't know yet, and isn't asked again", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await openExamDateQuestion(page, noProgressUser.id);
  const nextQuestion = page.getByRole("heading", { name: "What do you do now?" });

  await page.getByRole("button", { exact: true, name: "I don't know yet" }).click();

  await expect(nextQuestion).toBeVisible();

  await expect
    .poll(() => prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }))
    .toMatchObject({
      details: { answered: expect.arrayContaining(["targetDate"]) },
      targetDate: null,
    });

  await page.reload();

  await expect(nextQuestion).toBeVisible();
});

test("a school exam keeps the date picked, and today's counts as none", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await openExamDateQuestion(page, noProgressUser.id);
  const date = page.getByLabel("Date", { exact: true });
  const readGoal = () => prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

  // A phone's date picker fills in today when the field is tapped.
  await date.fill(new Date().toISOString().slice(0, 10));

  await expect(page.getByText("Pick a date after today.")).toBeHidden();

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();

  await expect
    .poll(readGoal)
    .toMatchObject({
      details: { answered: expect.arrayContaining(["targetDate"]) },
      targetDate: null,
    });

  const examDay = daysAfterLearnerToday({ days: 30, timeZone: "UTC" }).toISOString().slice(0, 10);

  await page.getByRole("button", { name: /^Back\b/u }).click();
  await date.fill(examDay);
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect.poll(readGoal).toMatchObject({ targetDate: new Date(`${examDay}T00:00:00.000Z`) });
});

test("Finish later waits for the last save and stays on failure so it can be retried", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createMappedGoal(noProgressUser.id);

  await prisma.goal.update({
    data: {
      details: {
        answered: ANSWERED.filter((step) => step !== "learningSupport"),
        subject: "algebra",
      },
    },
    where: { id: goal.id },
  });

  const fail = Promise.withResolvers<null>();
  let held = false;

  await page.route(answersOf(goal.id), async (route) => {
    if (!held) {
      held = true;
      await fail.promise;
      await route.abort("failed");
      return;
    }

    await route.continue();
  });

  await page.goto(`/start/${goal.id}`);
  const more = page.getByRole("button", { exact: true, name: "More" });
  const setupURL = new RegExp(`/start/${goal.id}$`, "u");

  try {
    await expect(page.getByRole("heading", { name: "What helps you learn?" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Skip" }).click();

    await expect.poll(() => held).toBe(true);

    await more.click();
    await page.getByRole("menuitem", { name: "Finish later" }).click();

    await expect(more).toHaveAttribute("aria-busy", "true");
    await expect(page).toHaveURL(setupURL);
  } finally {
    fail.resolve(null);
  }

  await expect(
    page.getByRole("alert").filter({ hasText: "That didn't go through." }),
  ).toBeVisible();

  await expect(page).toHaveURL(setupURL);

  await page.getByRole("button", { exact: true, name: "Try again" }).click();

  // A course with no questions written yet is passed by: the test is offered later, from the Plan.
  await expect(planReveal(page)).toBeVisible();

  await more.click();
  await page.getByRole("menuitem", { name: "Finish later" }).click();

  await expect(page).toHaveURL(/\/today$/u);

  await expect(readQuestions(noProgressUser.id)).resolves.toStrictEqual([
    { outcome: "declined", question: "learningSupport" },
  ]);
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

test("leaving after an answer didn't go through goes at once and asks it again next time", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createGoalAtAboutYou(noProgressUser.id);

  await page.route(answersOf(goal.id), (route) => route.abort("failed"));

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "That didn't go through." }),
  ).toBeVisible();

  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Finish later" }).click();

  await expect(page).toHaveURL(/\/today$/u);

  await page.unroute(answersOf(goal.id));
  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();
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

test("Back reopens an answered question with the learner's answer, before and after a reload", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await goalFixture({
    details: { answered: [] },
    planRevealedAt: null,
    prompt: `learn algebra ${randomUUID()}`,
    title: "Learn algebra",
    userId: noProgressUser.id,
  });

  await mapGoalSkills({ goalId: goal.id });
  await page.goto(`/start/${goal.id}`);

  const back = page.getByRole("button", { name: "Back to What you want from it" });
  const overview = page.getByRole("radio", { name: "Get an overview" });
  const level = page.getByRole("heading", { name: "How much do you already know?" });

  await overview.click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(level).toBeVisible();

  await back.click();

  await expect(overview).toBeChecked();

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect
    .poll(() => prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }))
    .toMatchObject({ details: { purpose: "overview" } });

  await page.goto(`/start/${goal.id}`);

  await expect(level).toBeVisible();

  await back.click();

  await expect(overview).toBeChecked();
});
