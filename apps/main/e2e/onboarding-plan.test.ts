import {
  type PlanTimeToCover,
  type PlanTimeToCoverInput,
} from "@zoonk/core/plans/time-advice-contract";
import { prisma } from "@zoonk/db";
import { holdScripts } from "@zoonk/e2e/hydration";
import { isJsonObject } from "@zoonk/utils/json";
import { expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import {
  ANSWERED,
  addOrderQuestions,
  answerDontKnow,
  createMappedGoal,
  testLeave,
  testQuestion,
} from "./onboarding-fixtures";
import { createStudyDay, openAs } from "./study-day";

/** The reveal's action names where it leads: lesson 1, the day's next step, or Today. */
const START_NAME = /^(?:Start(?: lesson 1)?|Go to Today)$/u;

function inMinutes(minutes: number): Date {
  return new Date(Date.now() + minutes * 60_000);
}

test.describe("Placement and the plan", () => {
  test("shows a saved audience switch in the open editor and lets the learner switch back", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createMappedGoal(noProgressUser.id);

    await prisma.goal.update({
      data: { audience: "practitioner", subjectIsDiscipline: true },
      where: { id: goal.id },
    });

    await page.goto(`/start/${goal.id}`);
    await page.getByRole("button", { name: "Adjust plan" }).click();
    const editor = page.getByRole("dialog", { name: "Adjust plan" });
    const everyone = editor.getByRole("radio", { name: /^For everyone/u });
    const professionals = editor.getByRole("radio", { name: /^For professionals/u });
    const confirm = page.getByRole("button", { name: "Change my plan" });

    await everyone.click();
    await confirm.click();

    await expect(everyone).toBeChecked();
    await expect(editor.getByText("Getting your new plan ready")).toBeVisible();

    await professionals.click();
    await confirm.click();

    await expect(professionals).toBeChecked();
    await expect(editor.getByText("Getting your new plan ready")).toBeHidden();
  });

  test("placement survives a refresh, welcomes 'I don't know yet' and ends on where the learner starts, then the plan", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createMappedGoal(noProgressUser.id);
    await addOrderQuestions(goal.id);
    await page.goto(`/start/${goal.id}`);
    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(testQuestion(page, 1)).toBeVisible();

    // Stopping on the first question would use no answer, so ✕ only leaves.
    const leave = testLeave(page);

    await expect(leave).not.toHaveAttribute("aria-haspopup");

    await answerDontKnow(page);

    await expect(testQuestion(page, 2)).toBeVisible();

    await page.reload();

    await expect(testQuestion(page, 2)).toBeVisible();
    await expect(leave).toHaveAttribute("aria-haspopup", "dialog");

    // Misses with no right answer send the test down to the first topic, where one more ends it.
    const next = page.getByRole("button", { exact: true, name: "Continue" });
    const asking = page.getByRole("progressbar", { name: /^Question \d+ of \d+$/u });

    for (let asked = 2; asked <= 8; asked += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await expect(asking.or(next).filter({ visible: true }).first()).toBeVisible();

      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      if (await next.isVisible()) {
        break;
      }

      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await answerDontKnow(page);
    }

    await next.click();

    await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();

    // Start opens the day: its first step where that can open at once, Today otherwise.
    await page.getByRole("button", { name: START_NAME }).click();

    await expect(page).toHaveURL((url) => ["/session", "/today"].includes(url.pathname));

    const [attempts, saved] = await Promise.all([
      prisma.attempt.count({ where: { itemId: { not: null }, userId: noProgressUser.id } }),
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
    ]);

    expect(attempts).toBeGreaterThanOrEqual(2);
    expect(saved.details).toMatchObject({ answered: expect.arrayContaining(["placement"]) });
    expect(saved.planRevealedAt).not.toBeNull();
  });

  test("Start pressed before the page hydrates opens the day's next step, not Today", async ({
    browser,
  }) => {
    const { goal, user } = await createStudyDay();
    const details = isJsonObject(goal.details) ? goal.details : {};
    const setup = Array.isArray(details.answered) ? details.answered : [];

    await prisma.goal.update({
      data: { details: { ...details, answered: [...setup, ...ANSWERED] }, planRevealedAt: null },
      where: { id: goal.id },
    });

    const page = await openAs(browser, user);
    const release = await holdScripts(page);
    await page.goto(`/start/${goal.id}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: START_NAME }).click();
    await release();

    await expect(page).toHaveURL((url) => url.pathname === "/session");

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(saved.planRevealedAt).not.toBeNull();
  });

  test("two taps on the first lesson row mark the plan revealed once", async ({ browser }) => {
    const { goal, lesson, session, user } = await createStudyDay();
    const details = isJsonObject(goal.details) ? goal.details : {};
    const setup = Array.isArray(details.answered) ? details.answered : [];

    await Promise.all([
      prisma.goal.update({
        data: { details: { ...details, answered: [...setup, ...ANSWERED] }, planRevealedAt: null },
        where: { id: goal.id },
      }),
      prisma.studySessionBlock.deleteMany({ where: { kind: "review", sessionId: session.id } }),
    ]);

    const page = await openAs(browser, user);

    const planRefresh = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/start/${goal.id}`) &&
        response.request().method() === "POST" &&
        response.request().postData() === JSON.stringify([goal.id]),
    );

    await page.goto(`/start/${goal.id}`);
    const refreshed = await planRefresh;
    const refreshAction = refreshed.request().headers()["next-action"];
    const release = Promise.withResolvers<null>();
    let marks = 0;

    await page.route(`**/start/${goal.id}`, async (route) => {
      const request = route.request();
      const action = request.headers()["next-action"];

      if (action && action !== refreshAction && request.postData() === JSON.stringify([goal.id])) {
        marks += 1;
        await release.promise;
      }

      await route.continue();
    });

    try {
      await page.getByRole("button", { name: /Lesson 1/u }).dblclick();

      await expect.poll(() => marks).toBeGreaterThan(0);
    } finally {
      release.resolve(null);
    }

    await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
    expect(marks).toBe(1);

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      planRevealedAt: expect.any(Date),
    });
  });
});

test("moves on with the learner's time at once, and a save that fails is sent again from Try again", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createMappedGoal(noProgressUser.id);

  await prisma.goal.update({
    data: {
      details: { answered: ANSWERED.filter((step) => step !== "schedule"), subject: "algebra" },
    },
    where: { id: goal.id },
  });

  // A course with no questions written yet is passed by: the test is offered later, from the Plan.
  await page.goto(`/start/${goal.id}`);

  await expect(
    page.getByRole("heading", { name: "How much time can you study each day?" }),
  ).toBeVisible();

  await page.getByLabel("Time a day", { exact: true }).selectOption("45");

  let failSave = true;

  await page.route(`**/v1/goals/${goal.id}/onboarding/answers`, async (route) => {
    if (failSave) {
      failSave = false;
      await route.abort("failed");
      return;
    }

    await route.continue();
  });

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  const failure = page.getByRole("alert").filter({ hasText: "That didn't go through." });

  await expect(failure).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Try again" }).first().click();

  await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();
  await expect(page.getByText("45 min", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(failure).toBeHidden();
});

test("saves the time shown while the plan works out what new study days need", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createMappedGoal(noProgressUser.id);
  const targetDate = new Date(Date.now() + 60 * 86_400_000);

  await prisma.goal.update({
    data: {
      details: { answered: ANSWERED.filter((step) => step !== "schedule"), subject: "algebra" },
      targetDate,
    },
    where: { id: goal.id },
  });

  const release = Promise.withResolvers<null>();

  await page.route(`**/v1/goals/${goal.id}/plan/time-to-cover`, async (route) => {
    const week: PlanTimeToCoverInput = JSON.parse(route.request().postData() ?? "{}");
    const fewerDays = (week.studyDays?.length ?? 0) < 5;

    if (fewerDays) {
      await release.promise;
    }

    const minutes = fewerDays ? 45 : 30;

    const json: PlanTimeToCover = {
      fittingDate: null,
      most: null,
      pastDate: false,
      readingNotice: false,
      ready: true,
      recommendedMinutes: minutes,
      suggested: { coveredShare: 1, everyTopic: true, kind: "everything", minutes, split: null },
      targetDate: targetDate.toISOString().slice(0, 10),
      targetDateNamedMonth: false,
    };

    await route.fulfill({ json });
  });

  // A course with no questions written yet is passed by: the test is offered later, from the Plan.
  await page.goto(`/start/${goal.id}`);

  const time = page.getByLabel("Time a day", { exact: true });
  const next = page.getByRole("button", { exact: true, name: "Continue" });

  await expect(time).toHaveValue("30");

  await page.getByRole("button", { exact: true, name: "Friday" }).click();

  await expect(next).toBeEnabled();

  await next.click();

  await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();

  release.resolve(null);

  const readMinutes = async () => {
    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
    return saved.dailyMinutes;
  };

  await expect.poll(readMinutes).toBe(30);
});

test("an exam plan waits on the reveal while its notice is read, then shows on its own", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  await page.clock.install();
  const goal = await createMappedGoal(noProgressUser.id, { exam: true });

  await Promise.all([
    prisma.goal.update({
      data: {
        details: { answered: [...ANSWERED, "placement", "target"], subject: "algebra" },
        generationRunId: goal.id,
      },
      where: { id: goal.id },
    }),
    prisma.plan.update({ data: { noticeWaitUntil: inMinutes(30) }, where: { goalId: goal.id } }),
  ]);

  await followRun({ events: [{ status: "completed", step: "createPlan" }], page, runId: goal.id });

  const completedRun = page.waitForResponse((response) =>
    response.url().includes(`/v1/generations/${goal.id}/events`),
  );

  await page.goto(`/start/${goal.id}`);
  const runResponse = await completedRun;
  await runResponse.finished();
  await page.clock.runFor(1);

  await expect(
    page.getByRole("heading", { level: 1, name: "Reading the exam's official documents" }),
  ).toBeVisible();

  await expect(page.getByRole("button", { exact: true, name: "Start" })).toHaveCount(0);

  const afterLongWait = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && response.url().endsWith(`/start/${goal.id}`),
  );

  await page.clock.fastForward(11 * 60_000);
  await afterLongWait;
  await page.clock.runFor(1);

  await expect(
    page.getByRole("heading", { name: "Reading the exam's official documents" }),
  ).toBeVisible();

  await prisma.plan.update({ data: { noticeWaitUntil: null }, where: { goalId: goal.id } });

  await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();
});
