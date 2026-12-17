import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { expect, test } from "./fixtures";
import { followRun, stopRuns } from "./generation-run";
import {
  ANSWERED,
  addOrderQuestions,
  createMappedGoal,
  mapGoalSkills,
  planReveal,
  testQuestion,
} from "./onboarding-fixtures";

/** The page gives a run 45 s to appear. */
const RUN_START_LIMIT_MS = 46_000;

/** Placement checks every 3 s, and a check in flight as the questions land leaves them to the next. */
const NEXT_CHECK_TIMEOUT_MS = 10_000;

/** `askedForTest`: the learner chose the short test on the level question, so it opens unoffered. */
async function createGoalBeingMapped({
  answered = ANSWERED,
  askedForTest = false,
  runId,
  userId,
}: {
  answered?: string[];
  askedForTest?: boolean;
  runId: string | null;
  userId: string;
}) {
  return goalFixture({
    details: { answered, subject: "algebra", ...(askedForTest && { placementRequested: true }) },
    // A test is only part of setup before the learner has seen the plan.
    ...(askedForTest && { planRevealedAt: null }),
    generationRunId: runId,
    prompt: `learn algebra ${randomUUID()}`,
    title: "Learn algebra",
    userId,
  });
}

test("logging in from a link to tailor a plan comes back to tailoring it", async ({ page }) => {
  const setup = `/start/${randomUUID()}?tailor=true`;

  await page.goto(setup);

  const login = page.getByRole("main").getByRole("link", { exact: true, name: "Log in" });
  const href = new URL((await login.getAttribute("href")) ?? "", page.url());

  expect(href.searchParams.get("next")).toBe(setup);
});

test.describe("Refreshing mid-onboarding", () => {
  test("comes back to the same question, and Start over sets the goal aside", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createGoalBeingMapped({
      answered: [],
      runId: null,
      userId: noProgressUser.id,
    });

    await page.goto(`/start/${goal.id}`);

    await page.getByRole("radio", { name: /^The basics/u }).click();

    // The next question shows at once; the refresh comes once the answer has saved behind it.
    const answerSaved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === `/v1/goals/${goal.id}/onboarding/answers`,
    );

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    const purpose = page.getByRole("heading", { name: "What do you want from it?" });

    await expect(purpose).toBeVisible();

    await answerSaved;

    await page.reload();

    await expect(purpose).toBeVisible();

    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: /^Start over/u }).click();

    const confirm = page.getByRole("alertdialog", { name: "Start over?" });
    await confirm.getByRole("button", { name: "Start over" }).click();

    await expect(page.getByRole("heading", { name: "What’s your goal?" })).toBeVisible();

    await expect
      .poll(async () => {
        const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
        return saved.status;
      })
      .toBe("archived");
  });
});

test.describe("Waiting for a test the learner asked for", () => {
  test("opens on the wait with a way on, survives a refresh, and Try again starts the test once its questions are there", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const runId = `e2e-steps-${randomUUID()}`;

    const goal = await createGoalBeingMapped({
      askedForTest: true,
      runId,
      userId: noProgressUser.id,
    });

    await followRun({
      events: [
        { entityId: goal.id, status: "started", step: "understandGoal" },
        { entityId: goal.id, status: "started", step: "buildSkillGraph" },
        { entityId: goal.id, status: "completed", step: "buildSkillGraph" },
        { entityId: goal.id, status: "started", step: "preparePlacement" },
      ],
      page,
      runId,
    });

    await page.goto(`/start/${goal.id}`);

    await expect(page.getByText("Getting your test ready")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Skip" })).toBeVisible();

    await page.reload();

    await expect(page.getByText("Getting your test ready")).toBeVisible();

    await mapGoalSkills({ goalId: goal.id });
    await addOrderQuestions(goal.id);

    // Only the question writer's last step hands a waiting test its questions, and no writer runs
    // here. So the wait ends as it does when that writer stops short, and the retry reads them.
    await prisma.$executeRaw`
      UPDATE goals SET details = jsonb_set(details, '{placementTest,attempt,search,failed}', 'true')
      WHERE id = ${goal.id}::uuid
    `;

    const retry = page.getByRole("button", { exact: true, name: "Try again" });

    await expect(retry).toBeVisible({ timeout: NEXT_CHECK_TIMEOUT_MS });

    await retry.click();

    await expect(testQuestion(page, 1)).toBeVisible();
  });
});

test.describe("When a wait can't go on", () => {
  test("a failed rebuild keeps the old plan hidden and offers Try again", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createMappedGoal(noProgressUser.id);
    const runId = `e2e-rebuild-${randomUUID()}`;

    await prisma.goal.update({
      data: {
        details: { answered: [...ANSWERED, "placement"], subject: "algebra" },
        generationRunId: runId,
      },
      where: { id: goal.id },
    });

    await prisma.plan.update({ data: { buildFailedAt: new Date() }, where: { goalId: goal.id } });

    await stopRuns({ entityId: goal.id, page });
    await page.goto(`/start/${goal.id}`);

    const failed = page.getByRole("alert").filter({ hasText: "Something went wrong on our side" });

    await expect(failed).toBeVisible();
    await expect(planReveal(page)).toBeHidden();

    await page.getByRole("button", { name: /^Try again/u }).click();

    await expect
      .poll(async () => {
        const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
        return saved.generationRunId;
      })
      .not.toBe(runId);

    await expect(failed).toBeVisible();
    await expect(planReveal(page)).toBeHidden();
  });

  test("a run that never starts is offered again while the learner thinks over a question", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createGoalBeingMapped({
      answered: [],
      runId: null,
      userId: noProgressUser.id,
    });

    await page.clock.install();
    await page.goto(`/start/${goal.id}`);

    const question = page.getByRole("heading", { name: "How much do you already know?" });

    await expect(question).toBeVisible();

    // Picking an answer shows the page is interactive, so its wait for the run has begun. It isn't
    // sent, since saving one starts the missing run.
    const basics = page.getByRole("radio", { name: /^The basics/u });
    await expectHydrated(basics);
    await basics.click();

    await expect(basics).toBeChecked();

    // The clock jumps past the limit rather than running through it, which would fire the 2 s ask
    // for the run's id some 20 times at once.
    await page.clock.fastForward(RUN_START_LIMIT_MS);

    const notice = page.getByRole("alert").filter({ hasText: "Something went wrong on our side" });

    await expect(notice).toBeVisible();
    await expect(question).toBeVisible();

    await stopRuns({ entityId: goal.id, page });

    await notice.getByRole("button", { name: "Try again" }).click();

    const stopped = page.getByRole("alert").filter({ hasText: "Something went wrong on our side" });

    await expect(stopped).toBeVisible();
    await expect(question).toBeVisible();

    await expect
      .poll(async () => {
        const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
        return saved.generationRunId;
      })
      .toEqual(expect.any(String));
  });
});
