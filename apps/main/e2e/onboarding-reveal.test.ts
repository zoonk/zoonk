import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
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

    await db
      .update(tables.goals)
      .set({ audience: "practitioner", planRevealedAt: new Date(), subjectIsDiscipline: true })
      .where(eq(tables.goals.id, goal.id));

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
      db
        .update(tables.goals)
        .set({ audience: "practitioner", planRevealedAt: new Date(), subjectIsDiscipline: true })
        .where(eq(tables.goals.id, goal.id)),
      db
        .insert(tables.onboardingMissions)
        .values({ done, userId: noProgressUser.id })
        .onConflictDoUpdate({ set: { done }, target: tables.onboardingMissions.userId }),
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
      db.$count(
        tables.attempts,
        matching.attempts({ itemId: { isNotNull: true }, userId: noProgressUser.id }),
      ),
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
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

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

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

  test("a guest who signs up from the reminder keeps the time they picked", async ({ page }) => {
    const userId = await ensureGuest(page);
    const { goal, lesson } = await createStudySet();
    await db.update(tables.goals).set({ userId }).where(eq(tables.goals.id, goal.id));

    await page.goto(`/learn/${lesson.id}`);
    await playStudyLesson(page);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await page.getByRole("combobox", { name: /^Daily email reminder/u }).selectOption("06:45");
    await page.getByRole("button", { name: "Create a free account" }).last().click();

    await expect(page).toHaveURL(/\/auth\/.*%252Ftoday/u);

    await expect(db.query.studyReminders.findFirst({ where: { userId } })).resolves.toMatchObject({
      emailOn: true,
      time: "06:45",
    });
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
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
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
    db
      .update(tables.goals)
      .set({
        details: { answered: [...ANSWERED, "placement", "target"], subject: "algebra" },
        generationRunId: goal.id,
      })
      .where(eq(tables.goals.id, goal.id)),
    db
      .update(tables.plans)
      .set({ noticeWaitUntil: inMinutes(30) })
      .where(eq(tables.plans.goalId, goal.id)),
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

  await db
    .update(tables.plans)
    .set({ noticeWaitUntil: null })
    .where(eq(tables.plans.goalId, goal.id));

  await pressArrived(page.getByRole("button", { exact: true, name: "See plan" }));

  await expect(planReveal(page)).toBeVisible();
});
