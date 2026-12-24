import { and, countRows, found, prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { type Page, expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import {
  ANSWERED,
  ORDER_STEPS,
  addOrderQuestions,
  createMappedGoal,
  questionOnScreen,
  solvePlacementEquation,
  sortSteps,
  stopTest,
  testLeave,
  testQuestion,
} from "./onboarding-fixtures";

/** A learn goal past onboarding whose topics each have a quick question and three to put in order. */
async function createLearnGoal(userId: string, { onboarding = false } = {}) {
  const goal = await createMappedGoal(userId);

  if (!onboarding) {
    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        details: { answered: [...ANSWERED, "placement"], subject: "algebra" },
        planRevealedAt: new Date(),
        timezone: "UTC",
      }),
    );
  }

  await addOrderQuestions(goal.id);
  return goal;
}

const MOST_QUESTIONS = 8;

const atQuestion = (page: Page, number: number) => expect(testQuestion(page, number)).toBeVisible();

async function answerRight(page: Page) {
  const asked = await questionOnScreen(page);
  const title = page.getByRole("heading", { level: 2, name: /Solve x \+|Put the/u });
  const solution = solvePlacementEquation(await title.innerText());

  if (solution) {
    await page.getByRole("radio", { exact: true, name: solution }).click();
  } else {
    await sortSteps(page, ORDER_STEPS);
  }

  // The drag sensor suppresses clicks for 50 ms after pointer release.
  await page.getByRole("button", { exact: true, name: "Confirm" }).click({ delay: 80 });

  await expect(asked).toBeHidden();
}

const skippedLessons = (goalId: string) =>
  countRows(
    prisma.orm.public.PlanItem.where((row) =>
      and(
        row.plan.some((plan) => plan.goalId.eq(goalId)),
        row.status.eq("testedOut"),
      ),
    ),
  );

async function finishTest(page: Page) {
  await page.getByRole("button", { exact: true, name: "Start" }).click();
  const result = page.getByText("You start here", { exact: true });
  const confirm = page.getByRole("button", { exact: true, name: "Confirm" });

  for (let asked = 0; asked < MOST_QUESTIONS; asked += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
    await expect(confirm.or(result).first()).toBeVisible();

    // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
    if (await result.isVisible()) {
      break;
    }

    // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
    await answerRight(page);
  }

  await expect(result).toBeVisible();
}

test.describe("Testing what you know from the plan", () => {
  test("a test finds where the learner starts, skips the lessons before it, and Undo restores them", async ({
    noProgressUser,
    userWithoutProgress: page,
  }, testInfo) => {
    const goal = await createLearnGoal(noProgressUser.id);

    await page.goto("/plan");
    await page.getByRole("link", { name: /Test what you know/u }).click();

    await expect(page.getByRole("heading", { name: "Skip what you already know" })).toBeVisible();
    await expect(page.getByText(/^Up to \d+ questions$/u)).toBeVisible();

    await finishTest(page);

    await expect(page.getByText(/^\d+ lessons? skipped$/u)).toBeVisible();
    expect(await skippedLessons(goal.id)).toBeGreaterThan(0);

    await page.screenshot({ path: testInfo.outputPath("placement-result.png") });

    await page.getByRole("button", { exact: true, name: "Undo" }).click();

    await expect(page.getByRole("heading", { name: "No lessons skipped" })).toBeVisible();
    await expect(page.getByText(/^The lessons? (?:is|are) back in your plan\.$/u)).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Undo" })).toBeHidden();
    await expect(page.getByRole("button", { exact: true, name: "Done" })).toBeEnabled();

    await page.screenshot({ path: testInfo.outputPath("placement-undo.png") });

    await page.getByRole("button", { exact: true, name: "Done" }).click();

    await expect(page.getByRole("link", { name: /Test what you know/u })).toBeVisible();
    expect(await skippedLessons(goal.id)).toBe(0);
  });

  test("coming back after another device moved the test on can't answer the question kept on screen", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    await createLearnGoal(noProgressUser.id);

    await page.goto("/plan");
    await page.getByRole("link", { name: /Test what you know/u }).click();
    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await atQuestion(page, 1);

    const other = await page.context().newPage();
    await other.goto("/placement-test");
    await atQuestion(other, 1);
    await answerRight(other);
    await atQuestion(other, 2);

    await testLeave(page).click();

    await expect(page).toHaveURL(/\/plan$/u);

    await holdActionAnswer(page, "/placement-test", {
      start: () => page.getByRole("link", { name: /Test what you know/u }).click(),
      whileHeld: async () => {
        // The question kept from the last visit stays on screen, but it can't be answered until
        // this visit has read where the test is.
        await atQuestion(page, 1);

        await expect(page.getByRole("button", { name: "I don’t know yet" })).toBeDisabled();
      },
    });

    await atQuestion(page, 2);

    await expect(page.getByRole("button", { name: "I don’t know yet" })).toBeEnabled();
  });

  test("an answer to a question another device moved past opens where the test is now", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    await createLearnGoal(noProgressUser.id);

    await page.goto("/placement-test");
    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await atQuestion(page, 1);

    const other = await page.context().newPage();
    await other.goto("/placement-test");
    await atQuestion(other, 1);
    await answerRight(other);
    await atQuestion(other, 2);

    await page.getByRole("button", { name: "I don’t know yet" }).click();

    await atQuestion(page, 2);

    await expect(page.getByText("Not saved yet")).toBeHidden();
  });

  test("reopens a test-out whose last answer was saved before finishing, and its Try again scores it", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const { goal, skills } = await languageGoalFixture({ userId: noProgressUser.id });
    const skill = skills.at(0);

    if (!skill) {
      throw new Error("Expected a language topic");
    }

    const item = await itemFixture({ skillId: skill.id });
    const attemptId = crypto.randomUUID();

    await Promise.all([
      attemptFixture({
        focusTestId: attemptId,
        isPlacement: true,
        itemId: item.id,
        skillId: skill.id,
        userId: noProgressUser.id,
      }),
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          details: { answered: [...ANSWERED, "placement"], level: "B1" },
          planRevealedAt: new Date(),
        }),
      ),
      prisma.orm.public.TestOut.create({
        goalId: goal.id,
        id: attemptId,
        level: "B2",
        questions: [{ id: item.id, skillId: skill.id }],
        userId: noProgressUser.id,
      }),
    ]);

    await page.goto("/level-test");
    await page.getByRole("radio", { name: /Test out of B2/u }).click();
    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page.getByText("Not saved yet")).toBeVisible();

    const retry = page.getByRole("button", { exact: true, name: "Try again" });

    await expectHydrated(retry);
    await retry.click();

    await expect(page.getByRole("heading", { name: "Your next lessons" })).toBeVisible();

    const finished = await prisma.orm.public.TestOut.where({ id: attemptId }).firstOrThrow();

    expect(finished.finishedAt).toBeInstanceOf(Date);

    expect(await countRows(prisma.orm.public.Attempt.where({ focusTestId: attemptId }))).toBe(1);
  });
});

test("onboarding's test ends on where the learner starts, which a reload keeps", async ({
  noProgressUser,
  userWithoutProgress: page,
}, testInfo) => {
  const goal = await createLearnGoal(noProgressUser.id, { onboarding: true });

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "Where would you like to start?" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /^Test/u })).toBeChecked();
  await expect(page.getByRole("radio", { name: /^First lesson/u })).not.toBeChecked();

  await expect(testLeave(page)).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("offer-cards.png") });
  await page.getByRole("button", { exact: true, name: "Start" }).click();
  await atQuestion(page, 1);
  await answerRight(page);

  await stopTest(page);
  const result = page.getByRole("heading", { level: 1 }).filter({ visible: true });

  await expect(page.getByRole("button", { exact: true, name: "Continue" })).toBeVisible();

  const title = await result.innerText();

  await page.reload();

  await expect(result).toHaveText(title);

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Choosing your first lessons" }),
  ).toBeVisible();
});

test("Leave opens Today while an onboarding answer is still on its way", async ({
  authenticatedPage: page,
  withProgressUser,
}) => {
  const goal = await createLearnGoal(withProgressUser.id, { onboarding: true });
  const path = `/start/${goal.id}`;
  await page.setViewportSize({ height: 860, width: 390 });
  await page.goto(path);
  const start = page.getByRole("button", { exact: true, name: "Start" });
  await expectHydrated(start);
  await start.click();
  await atQuestion(page, 1);
  const skip = page.getByRole("button", { name: "I don’t know yet" });
  const leave = testLeave(page);
  await expectHydrated(skip);
  await expectHydrated(leave);

  await holdActionAnswer(page, path, {
    start: () => skip.click(),
    whileHeld: async () => {
      await expect(skip).toBeDisabled();

      await leave.click();

      await expect(page).toHaveURL(/\/today$/u);
      await expect(skip).toBeHidden();
    },
  });

  await page.goto(path);
  await atQuestion(page, 2);
});
