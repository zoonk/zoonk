import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { warmUpFixture } from "@zoonk/testing/fixtures/warm-ups";
import { captureAnalytics } from "./analytics";
import { type Page, expect, test } from "./fixtures";
import { type StreamEvent, followRun } from "./generation-run";
import { confirmLessonWriter } from "./lesson-writer";
import { mapGoalSkills } from "./onboarding-fixtures";
import { openAs, writeStudyLesson } from "./study-flow";
import { createStudySet } from "./study-set";

/** The wait asks the plan every 3 s while it's being built. */
const NEXT_CHECK_TIMEOUT_MS = 10_000;

/** Onboarding's last screen, while the first set's lessons are outlined. */
const LAST_SCREEN = "Choosing your first lessons";

const FIRST_CARD = "Why do beekeepers puff smoke into a hive before opening it?";

const PLAY_QUIZ = "Play a quiz";

/**
 * A goal at the end of onboarding while its plan is built, by a run that already reported its deck. A
 * page opened on the wait reads the deck after it draws, so the quiz is offered, not shown.
 */
async function openPlanWait({
  events = [],
  openingLessonId = null,
  page,
  userId,
}: {
  events?: StreamEvent[];
  openingLessonId?: string | null;
  page: Page;
  userId: string;
}) {
  const runId = `e2e-warm-up-${randomUUID()}`;

  const [deck, goal] = await Promise.all([
    warmUpFixture(),
    goalFixture({
      details: { answered: ["purpose", "targetDate", "level", "buddy", "placement"] },
      generationRunId: runId,
      openingLessonId,
      prompt: `learn beekeeping ${randomUUID()}`,
      title: "Learn beekeeping",
      userId,
    }),
  ]);

  // As creating the goal does: an empty plan its build replaces.
  await prisma.plan.create({ data: { goalId: goal.id } });

  await followRun({
    events: [
      { entityId: goal.id, status: "started", step: "understandGoal" },
      { status: "completed", step: "warmUpReady", warmUpId: deck.id },
      { entityId: goal.id, status: "started", step: "buildSkillGraph" },
      ...events,
    ],
    page,
    runId,
  });

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "Building your plan" })).toBeVisible();

  return { deck, goal };
}

/** The goal's first lesson, being written by a run that never finishes here. */
async function addFirstLessonBeingWritten({ goalId, page }: { goalId: string; page: Page }) {
  const runId = `e2e-warm-up-lesson-${randomUUID()}`;

  const [lesson, plan] = await Promise.all([
    libraryLessonFixture({ contentRunId: runId, contentStatus: "running" }),
    prisma.plan.findUniqueOrThrow({ where: { goalId } }),
  ]);

  await planItemFixture({ lessonId: lesson.id, planId: plan.id });

  await Promise.all([
    followRun({
      events: [{ entityId: lesson.id, status: "started", step: "planLesson" }],
      page,
      runId,
    }),
    confirmLessonWriter({ lessonId: lesson.id, page, runId }),
  ]);

  return lesson;
}

test("a learner who guessed stays once the plan is ready, and the first lesson's wait deals the next card", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const events = await captureAnalytics(page);

  const readDeck = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).pathname.startsWith("/v1/warm-ups/"),
  );

  const { deck, goal } = await openPlanWait({ page, userId: noProgressUser.id });
  const deckResponse = await readDeck;

  expect(deckResponse.status()).toBe(200);

  await page.getByRole("button", { name: PLAY_QUIZ }).click();

  await expect.poll(() => events.filter((event) => event.name === "Warm-Up Shown").length).toBe(1);

  await page.reload();
  await page.getByRole("button", { name: PLAY_QUIZ }).click();

  const card = page.getByRole("radiogroup", { name: FIRST_CARD });

  await card.getByRole("radio", { name: /alarm scent/u }).click();

  await expect(page.getByText("Good guess!")).toBeVisible();

  await expect
    .poll(() => events.filter((event) => event.name === "Warm-Up Answered").length)
    .toBe(1);

  expect(events.filter((event) => event.name === "Warm-Up Shown")).toHaveLength(1);

  await mapGoalSkills({ goalId: goal.id });

  await expect(page.getByRole("heading", { name: "Your plan is ready" })).toBeVisible({
    timeout: NEXT_CHECK_TIMEOUT_MS,
  });

  await expect(page.getByRole("button", { name: "Next guess" })).toBeHidden();

  await page.getByRole("button", { name: "See plan" }).click();

  await expect(page.getByRole("heading", { level: 1, name: LAST_SCREEN })).toBeVisible();

  await prisma.goal.update({ data: { warmUpId: deck.id }, where: { id: goal.id } });
  const lesson = await addFirstLessonBeingWritten({ goalId: goal.id, page });
  await page.goto(`/learn/${lesson.id}`);

  await expect(
    page.getByRole("radiogroup", { name: "How many eyes does a honey bee have?" }),
  ).toBeVisible();

  // The title says the lesson is getting ready, so the strip under it says the step it's on.
  await expect(
    page.getByRole("heading", { level: 1, name: "Getting your lesson ready" }),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: /^Planning the lesson/u })).toBeVisible();
});

test("a learner who didn't guess moves on to the plan as soon as it's ready", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { goal } = await openPlanWait({ page, userId: noProgressUser.id });

  await expect(page.getByRole("button", { name: PLAY_QUIZ })).toBeVisible();

  await mapGoalSkills({ goalId: goal.id });

  await expect(page.getByRole("heading", { level: 1, name: LAST_SCREEN })).toBeVisible({
    timeout: NEXT_CHECK_TIMEOUT_MS,
  });
});

test("a learner who guessed on the session's first lesson wait sees every step done once the lesson is written", async ({
  browser,
}) => {
  const [{ goal, lesson, user }, deck] = await Promise.all([
    createStudySet({ written: false }),
    warmUpFixture(),
  ]);

  const runId = `e2e-warm-up-session-${randomUUID()}`;

  const events: StreamEvent[] = [
    { entityId: lesson.id, status: "started", step: "planLesson" },
    { entityId: lesson.id, status: "completed", step: "planLesson" },
    { entityId: lesson.id, status: "started", step: "writeLesson" },
  ];

  await Promise.all([
    prisma.goal.update({ data: { warmUpId: deck.id }, where: { id: goal.id } }),
    prisma.lesson.update({
      data: { contentRunId: runId, contentStatus: "running" },
      where: { id: lesson.id },
    }),
  ]);

  const page = await openAs(browser, user);
  await followRun({ events, page, runId });
  await confirmLessonWriter({ lessonId: lesson.id, page, runId });
  await page.goto("/session");

  const card = page.getByRole("radiogroup", { name: FIRST_CARD });
  await card.getByRole("radio", { name: /alarm scent/u }).click();

  await expect(page.getByText("Good guess!")).toBeVisible();

  const steps = page.getByRole("list", { name: "Writing your lesson" }).getByRole("listitem");

  await expect(steps).toHaveText([
    /^Planning the lesson, done/u,
    /^Writing the lesson, in progress/u,
    /^Highlighting the key ideas, not started yet/u,
    /^Drawing the pictures, not started yet/u,
  ]);

  await writeStudyLesson(lesson.id);
  events.push({ entityId: lesson.id, status: "completed", step: "lessonReady" });

  await expect(page.getByRole("status").filter({ hasText: "Your lesson is ready." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next guess" })).toBeHidden();
  await expect(page.getByText(/^Smoke masks the alarm scent/u)).toBeVisible();

  await expect(steps).toHaveText([
    /^Planning the lesson, done/u,
    /^Writing the lesson, done/u,
    /^Highlighting the key ideas, done/u,
    /^Drawing the pictures, done/u,
  ]);

  await page.getByRole("main").getByRole("button", { exact: true, name: "Start" }).click();

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);

  await page.context().close();
});

for (const stopped of [false, true]) {
  test(`a learner starts lesson 1 while the plan ${stopped ? "has stopped" : "is building"}`, async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const lesson = await libraryLessonFixture({
      contentStatus: "completed",
      title: "Why birds sing at dawn",
    });

    const events: StreamEvent[] = [
      {
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        status: "started",
        step: "writeFirstLesson",
      },
      { lessonId: lesson.id, status: "completed", step: "firstLessonReady" },
    ];

    if (stopped) {
      events.push({ reason: "aiGenerationFailed", status: "error", step: "workflowError" });
    }

    await openPlanWait({ events, openingLessonId: lesson.id, page, userId: noProgressUser.id });

    const note = page.getByText("Your plan will be waiting when you finish.");

    if (stopped) {
      await expect(page.getByRole("heading", { name: "Building your plan stopped" })).toBeVisible();
      await expect(page.getByRole("button", { exact: true, name: "Try again" })).toBeVisible();
      await expect(note).toHaveCount(0);
    } else {
      await expect(note).toBeVisible();
    }

    await page.getByRole("link", { exact: true, name: "Start lesson 1" }).click();

    await expect(page).toHaveURL(new RegExp(`/learn/${lesson.id}`, "u"));
  });
}

test("a failed first lesson stops writing even when the goal replays its start", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const lesson = await libraryLessonFixture({
    contentStatus: "failed",
    title: "Why birds sing at dawn",
  });

  const { goal } = await openPlanWait({
    events: [
      {
        at: Date.now(),
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        status: "started",
        step: "writeFirstLesson",
      },
      { reason: "aiGenerationFailed", status: "error", step: "workflowError" },
    ],
    openingLessonId: lesson.id,
    page,
    userId: noProgressUser.id,
  });

  const row = page.locator('[data-slot="first-lesson-row"]');

  await expect(row.getByText("Something went wrong on our side.")).toBeVisible();
  await expect(row.getByText("Writing about 5 short screens")).toHaveCount(0);
  await expect(row.getByText("Ready to start")).toHaveCount(0);

  const clock = row.locator(".font-mono");
  const stoppedTime = await clock.textContent();
  await page.clock.install();
  await page.clock.runFor(3000);

  await expect(clock).toHaveText(stoppedTime ?? "");
  await expect(page.getByRole("button", { exact: true, name: "Try again" })).toBeVisible();

  await page.clock.resume();

  await page.route("**/v1/generations/*/events**", async (route) => {
    if (
      route
        .request()
        .url()
        .includes(goal.generationRunId ?? "")
    ) {
      await route.fallback();
      return;
    }

    await route.fulfill({
      body: `data: ${JSON.stringify({ at: Date.now(), lessonId: lesson.id, lessonTitle: lesson.title, status: "started", step: "writeFirstLesson" })}\n\n`,
      contentType: "text/event-stream",
    });
  });

  await page.route(/\/v1\/generations\/[^/]+$/u, (route) =>
    route.fulfill({ json: { status: "running" } }),
  );

  await page.getByRole("button", { exact: true, name: "Try again" }).click();

  await expect(row.getByText("Writing about 5 short screens")).toBeVisible();
  await expect(row.getByText("Something went wrong on our side.")).toHaveCount(0);
});
