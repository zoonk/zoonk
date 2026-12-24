import { and, countRows, found, prisma } from "@zoonk/db";
import { holdScripts } from "@zoonk/e2e/hydration";
import { pressArrived } from "./arrived-action";
import { expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import {
  ANSWERED,
  addOrderQuestions,
  answerDontKnow,
  createMappedGoal,
  planReveal,
  testLeave,
  testQuestion,
} from "./onboarding-fixtures";
import { goOnTo, openAs, playStudyLesson, pressThrough } from "./study-flow";
import { CHAPTERS, createStudySet } from "./study-set";

function inMinutes(minutes: number): Date {
  return new Date(Date.now() + minutes * 60_000);
}

test.describe("Placement and the plan", () => {
  test("shows a saved audience switch in the open editor and lets the learner switch back", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createMappedGoal(noProgressUser.id);

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        audience: "practitioner",
        planRevealedAt: new Date(),
        subjectIsDiscipline: true,
      }),
    );

    await page.goto("/plan");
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

  test("a plan change that finishes a mission plays it once the editor closes, then goes back to the plan", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createMappedGoal(noProgressUser.id);
    const done = ["askBuddy", "explain", "mindMap", "saveLesson", "upload"];

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          audience: "practitioner",
          planRevealedAt: new Date(),
          subjectIsDiscipline: true,
        }),
      ),
      prisma.orm.public.OnboardingMissions.upsert({
        conflictOn: ["userId"],
        create: { done, userId: noProgressUser.id },
        update: { done },
      }),
    ]);

    await page.goto("/plan");
    await page.getByRole("button", { name: "Adjust plan" }).click();
    const editor = page.getByRole("dialog", { name: "Adjust plan" });
    await editor.getByRole("radio", { name: /^For everyone/u }).click();
    await page.getByRole("button", { name: "Change my plan" }).click();

    await expect(editor.getByText("Getting your new plan ready")).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(page.getByRole("heading", { name: "Study tools" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Study tools" })).toBeHidden();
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
    const asking = page.getByRole("progressbar", { name: /^Question \d+ of up to \d+$/u });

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

    await expect(planReveal(page)).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page).toHaveURL(/\/today$/u);

    const [attempts, saved] = await Promise.all([
      countRows(
        prisma.orm.public.Attempt.where((row) =>
          and(row.itemId.isNotNull(), row.userId.eq(noProgressUser.id)),
        ),
      ),
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ]);

    expect(attempts).toBeGreaterThanOrEqual(2);
    expect(saved.details).toMatchObject({ answered: expect.arrayContaining(["placement"]) });
    expect(saved.planRevealedAt).not.toBeNull();
  });

  test("Start before hydration opens the first set's lesson, then Done and the first reminder", async ({
    browser,
  }) => {
    const { goal, lesson, user } = await createStudySet({
      goal: { details: { answered: [...ANSWERED, "placement"] }, planRevealedAt: null },
    });

    const page = await openAs(browser, user);
    const release = await holdScripts(page);
    await page.goto(`/start/${goal.id}`, { waitUntil: "domcontentloaded" });

    await expect(
      page.getByRole("heading", { exact: true, name: "Your plan is ready" }),
    ).toBeVisible();

    const initialSet = page.getByRole("main");

    for (const title of CHAPTERS[0].lessons) {
      // oxlint-disable-next-line no-await-in-loop -- Each lesson in the reveal must be visible.
      await expect(initialSet.getByText(title, { exact: true })).toBeVisible();
    }

    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await release();

    await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);

    const saved = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    expect(saved.planRevealedAt).not.toBeNull();

    await playStudyLesson(page);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Same time tomorrow?" })).toBeVisible();
    await expect(page.getByText("Daily email reminder")).toBeVisible();

    await page.getByRole("button", { name: "Not now" }).click();
    await goOnTo(page, "Finding the new price");
    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await playStudyLesson(page);

    await pressThrough(
      page,
      () => page.getByRole("button", { exact: true, name: "Continue" }).click(),
      page.getByRole("heading", { level: 1, name: "Comparing discounts" }),
    );
  });

  test("two taps on the first lesson row mark the plan revealed once", async ({ browser }) => {
    const { goal, lesson, user } = await createStudySet({
      goal: { details: { answered: [...ANSWERED, "placement"] }, planRevealedAt: null },
    });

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

    // The press writes the open reveal into the address, so the save goes to it with its query.
    await page.route(
      (url) => url.pathname === `/start/${goal.id}`,
      async (route) => {
        const request = route.request();
        const action = request.headers()["next-action"];

        if (
          action &&
          action !== refreshAction &&
          request.postData() === JSON.stringify([goal.id])
        ) {
          marks += 1;
          await release.promise;
        }

        await route.continue();
      },
    );

    try {
      await page.getByRole("button", { name: lesson.title }).dblclick();

      await expect.poll(() => marks).toBeGreaterThan(0);
    } finally {
      release.resolve(null);
    }

    await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
    expect(marks).toBe(1);

    await expect(
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ planRevealedAt: expect.any(Date) });
  });
});

test("an exam plan waits on the reveal while its notice is read, then for the learner to open it", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  await page.clock.install();
  const goal = await createMappedGoal(noProgressUser.id, { exam: true });

  await Promise.all([
    found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        details: { answered: [...ANSWERED, "placement", "target"], subject: "algebra" },
        generationRunId: goal.id,
      }),
    ),
    found(
      prisma.orm.public.Plan.where({ goalId: goal.id }).updateAll({
        noticeWaitUntil: inMinutes(30),
      }),
    ),
  ]);

  await followRun({ events: [{ status: "completed", step: "createPlan" }], page, runId: goal.id });

  const completedRun = page.waitForResponse((response) =>
    response.url().includes(`/v1/generations/${goal.id}/events`),
  );

  await page.goto(`/start/${goal.id}`);
  const runResponse = await completedRun;
  await runResponse.finished();
  await page.clock.runFor(1);

  const reading = page.getByText("Reading the exam’s official documents");

  await expect(reading).toBeVisible();

  await expect(page.getByRole("button", { exact: true, name: "Start" })).toHaveCount(0);

  const afterLongWait = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && response.url().endsWith(`/start/${goal.id}`),
  );

  await page.clock.fastForward(11 * 60_000);
  await afterLongWait;
  await page.clock.runFor(1);

  await expect(reading).toBeVisible();

  await found(
    prisma.orm.public.Plan.where({ goalId: goal.id }).updateAll({ noticeWaitUntil: null }),
  );

  await pressArrived(page.getByRole("button", { exact: true, name: "See plan" }));

  await expect(planReveal(page)).toBeVisible();
});
