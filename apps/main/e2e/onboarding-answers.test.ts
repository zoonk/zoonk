import { randomUUID } from "node:crypto";
import { type Page, type Route } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { daysAfterLearnerToday, goalFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { expect, test } from "./fixtures";
import {
  ANSWERED,
  createMappedGoal,
  mapGoalSkills,
  planReveal,
  reachProfileQuestion,
} from "./onboarding-fixtures";

const BEFORE_ABOUT_YOU = ["level", "buddy"];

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
  return db.query.profileAnswers.findMany({
    columns: { outcome: true, question: true },
    orderBy: { answeredAt: "asc" },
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

  await reachProfileQuestion(page, "Do you work or study?");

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

  await reachProfileQuestion(page, "Do you work or study?");

  await page.getByRole("button", { exact: true, name: "Skip" }).dblclick();

  await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();

  await expect
    .poll(() => readQuestions(noProgressUser.id))
    .toStrictEqual([{ outcome: "declined", question: "work" }]);

  await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();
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
    await reachProfileQuestion(page, "Do you work or study?");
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

  await page.getByRole("button", { exact: true, name: "I don’t know yet" }).click();

  await reachProfileQuestion(page, "Do you work or study?");

  await expect
    .poll(() => db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow))
    .toMatchObject({
      details: { answered: expect.arrayContaining(["targetDate"]) },
      targetDate: null,
    });

  await page.reload();

  await reachProfileQuestion(page, "Do you work or study?");
});

test("a school exam keeps the date picked, and today's counts as none", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await openExamDateQuestion(page, noProgressUser.id);
  const date = page.getByLabel("Date", { exact: true });
  const readGoal = () => db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow);

  // A phone's date picker fills in today when the field is tapped.
  await date.fill(new Date().toISOString().slice(0, 10));

  await expect(page.getByText("Pick a date after today.")).toBeHidden();

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await reachProfileQuestion(page, "Do you work or study?");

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

  await db
    .update(tables.goals)
    .set({
      details: {
        answered: ANSWERED.filter((step) => step !== "learningSupport"),
        subject: "algebra",
      },
    })
    .where(eq(tables.goals.id, goal.id));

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
    await reachProfileQuestion(page, "How do you learn best?");

    await page.getByRole("button", { exact: true, name: "Skip" }).click();

    await expect.poll(() => held).toBe(true);

    await more.click();
    await page.getByRole("menuitem", { name: "Finish later" }).click();

    await expect(more).toHaveAttribute("aria-busy", "true");
    await expect(page).toHaveURL(setupURL);
  } finally {
    fail.resolve(null);
  }

  await expect(page.getByRole("alert").filter({ hasText: "Not saved yet" })).toBeVisible();

  await expect(page).toHaveURL(setupURL);

  await page.getByRole("button", { exact: true, name: "Try again" }).click();

  // A course whose questions are still being written offers its test all the same.
  await page.getByRole("radio", { name: /^First lesson/u }).click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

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

  await reachProfileQuestion(page, "Do you work or study?");

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();

  const failure = page.getByRole("alert").filter({ hasText: "Not saved yet" });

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

  await reachProfileQuestion(page, "Do you work or study?");

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Not saved yet" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Finish later" }).click();

  await expect(page).toHaveURL(/\/today$/u);

  await page.unroute(answersOf(goal.id));
  await page.goto(`/start/${goal.id}`);

  await reachProfileQuestion(page, "Do you work or study?");
});

test("a guest whose goal is still being set up is offered an account or their own for a new goal, and leaving leads back to it", async ({
  page,
}) => {
  const userId = await ensureGuest(page);

  const goal = await goalFixture({
    details: { answered: ["buddy"], countryDependent: true, subject: "law" },
    kind: "exam",
    planRevealedAt: null,
    prompt: `pass the bar exam ${randomUUID()}`,
    title: "Pass the bar exam",
    userId,
  });

  await usageRecordsFixture({ count: 1, kind: "goal", userId });

  await page.goto("/start");

  await expect(
    page.getByRole("heading", { name: "More goals at once come with a free account" }),
  ).toBeVisible();

  await expect(page).toHaveURL(/\/start$/u);

  const main = page.getByRole("main");

  await expect(main.getByRole("link", { name: "Create a free account" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Log in" })).toBeVisible();

  await page.getByRole("link", { name: "Leave" }).click();
  await main.getByRole("link", { exact: true, name: "Continue" }).click();

  await expect(page).toHaveURL(new RegExp(`/start/${goal.id}$`, "u"));

  await expect(page.getByRole("heading", { name: "Which country’s exam is it?" })).toBeVisible();
});

test("Back reopens an answered question with the learner's answer, before and after a reload", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await goalFixture({
    details: { answered: ["buddy"] },
    planRevealedAt: null,
    prompt: `learn algebra ${randomUUID()}`,
    title: "Learn algebra",
    userId: noProgressUser.id,
  });

  await mapGoalSkills({ goalId: goal.id });
  await page.goto(`/start/${goal.id}`);

  const back = page.getByRole("button", { name: "Back to Your level" });
  const basics = page.getByRole("radio", { name: /^The basics/u });

  await basics.click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await reachProfileQuestion(page, "Do you work or study?");

  await back.click();

  await expect(basics).toBeChecked();

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect
    .poll(() => db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow))
    .toMatchObject({ details: { level: "basic" } });

  await page.goto(`/start/${goal.id}`);

  await reachProfileQuestion(page, "Do you work or study?");

  await back.click();

  await expect(basics).toBeChecked();
});
