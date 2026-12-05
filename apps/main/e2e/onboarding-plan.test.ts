import {
  type PlanTimeToCover,
  type PlanTimeToCoverInput,
} from "@zoonk/core/plans/time-advice-contract";
import { prisma } from "@zoonk/db";
import { centerOf, holdScripts } from "@zoonk/e2e/hydration";
import { isJsonObject } from "@zoonk/utils/json";
import { expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import { asPersona } from "./learn-personas";
import {
  ANSWERED,
  addOrderQuestions,
  answerDontKnow,
  createMappedGoal,
  testLeave,
  testQuestion,
} from "./onboarding-fixtures";
import { createStudyDay, openAs } from "./study-day";

function inMinutes(minutes: number): Date {
  return new Date(Date.now() + minutes * 60_000);
}

async function makeRevealPending(goalId: string) {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
  const details = isJsonObject(goal.details) ? goal.details : {};

  await prisma.goal.update({
    data: { details: { ...details, answered: [...ANSWERED, "placement"] }, planRevealedAt: null },
    where: { id: goalId },
  });
}

test.describe("Placement and the plan", () => {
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
    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page).toHaveURL((url) => ["/session", "/today"].includes(url.pathname));

    const [attempts, saved] = await Promise.all([
      prisma.attempt.count({ where: { itemId: { not: null }, userId: noProgressUser.id } }),
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
    ]);

    expect(attempts).toBeGreaterThanOrEqual(2);
    expect(saved.details).toMatchObject({ answered: expect.arrayContaining(["placement"]) });
    expect(saved.planRevealedAt).not.toBeNull();
  });

  test("the new plan lists everything it holds, and a phase opens in place to its chapters", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "stocks" }, async ({ page, user }) => {
      await makeRevealPending(user.goalId);
      await page.goto(`/start/${user.goalId}`);

      const path = page.getByRole("region", { name: "Your path" });
      const phases = path.getByRole("button", { expanded: false });

      await expect(phases).toHaveCount(4);
      await expect(page.getByRole("region", { name: "Today" })).toHaveCount(0);

      // The phase being worked through holds the place, so nothing after it is drawn as walked.
      await expect(path.locator("[data-slot=path-row]").first()).toHaveAttribute(
        "data-rail",
        "place",
      );

      const first = path.getByRole("button").first();
      await first.click();

      await expect(first).toHaveAttribute("aria-expanded", "true");
      await expect(path.getByRole("list").last().getByRole("listitem").first()).toBeVisible();
      await expect(path.getByRole("link")).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`/start/${user.goalId}$`, "u"));
    });
  });

  test("the first plan phase takes a press aimed before the buddy arrives", async ({ browser }) => {
    await asPersona(browser, { persona: "stocks" }, async ({ page, user }) => {
      await makeRevealPending(user.goalId);
      await page.setViewportSize({ height: 720, width: 1280 });
      const release = await holdScripts(page);
      await page.goto(`/start/${user.goalId}`, { waitUntil: "domcontentloaded" });

      const path = page.getByRole("region", { name: "Your path" });
      const phase = path.getByRole("button").first();
      const buddy = page.locator('[data-slot="onboarding-heading"] [data-slot="buddy"]');

      await expect(phase).toBeInViewport();
      await expect(buddy).toHaveCount(0);

      await page.evaluate(() => document.fonts.ready);
      const { x, y } = await centerOf(phase);
      await page.mouse.move(x, y);

      await release();

      await expect(buddy).toBeVisible();

      await page.mouse.click(x, y);

      await expect(phase).toHaveAttribute("aria-expanded", "true");
    });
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
    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await release();

    await expect(page).toHaveURL((url) => url.pathname === "/session");

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(saved.planRevealedAt).not.toBeNull();
  });
});

test("keeps the learner's time when saving it fails, and saves it on the next try", async ({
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

  await page.route(`**/start/${goal.id}`, async (route) => {
    const request = route.request();
    const savesTime = request.method() === "POST" && request.postData()?.includes('"schedule"');

    if (savesTime && failSave) {
      failSave = false;
      await route.abort();
      return;
    }

    await route.continue();
  });

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "That didn't save." })).toBeVisible();
  await expect(page.getByLabel("Time a day", { exact: true })).toHaveValue("45");

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();
  await expect(page.getByText("45 min", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "That didn't save." })).toBeHidden();
});

test("waits for the time new study days need before saving the suggestion", async ({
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

  await expect(next).toBeDisabled();

  release.resolve(null);

  await expect(time).toHaveValue("45");

  await next.click();

  await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();

  const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

  expect(saved.dailyMinutes).toBe(45);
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
