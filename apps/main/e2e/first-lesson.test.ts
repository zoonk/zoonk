import { randomUUID } from "node:crypto";
import { type Locator, type Response } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { pressArrived } from "./arrived-action";
import { type Page, expect, test } from "./fixtures";
import { type StreamEvent, followRun } from "./generation-run";
import { createTap, deliverTap } from "./late-tap";
import { ANSWERED, mapGoalSkills, planReveal } from "./onboarding-fixtures";
import { openAs, playStudyLesson, pressThrough, storyOnward } from "./study-flow";
import { createStudySet } from "./study-set";

/** A wait asks the plan and lesson 1 every 3 s, and the run's stream reconnects about as often. */
const NEXT_CHECK_TIMEOUT_MS = 15_000;

const ALL_ANSWERED = [...ANSWERED, "placement"];

async function createWaitingGoal({
  answered = [],
  page,
  userId,
}: {
  answered?: string[];
  page: Page;
  userId: string;
}) {
  const runId = `e2e-first-lesson-${randomUUID()}`;

  const { lesson } = await playableLessonFixture({
    lesson: { contentStatus: "running", title: "Why birds sing at dawn" },
    steps: ["check"],
  });

  const goal = await goalFixture({
    details: { answered },
    generationRunId: runId,
    openingLessonId: lesson.id,
    planRevealedAt: null,
    prompt: `learn birdsong ${randomUUID()}`,
    title: "Learn birdsong",
    userId,
  });

  // As creating the goal does: an empty plan its build replaces.
  await prisma.plan.create({ data: { goalId: goal.id } });

  const events: StreamEvent[] = [
    { entityId: goal.id, status: "started", step: "understandGoal" },
    {
      lessonId: lesson.id,
      lessonMinutes: lesson.estimatedMinutes,
      lessonTitle: lesson.title,
      status: "started",
      step: "writeFirstLesson",
    },
  ];

  await followRun({ events, page, runId });

  const finishLesson = async () => {
    await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lesson.id } });

    events.push({ lessonId: lesson.id, status: "completed", step: "firstLessonReady" });
  };

  return { events, finishLesson, goal, lesson };
}

async function finishTo(page: Page, arrived: Locator) {
  await playStudyLesson(page);

  await pressThrough(page, () => storyOnward(page).click({ timeout: 1000 }), arrived);
}

test("lesson 1 getting ready behind a question keeps the answer picked, and answering goes on", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { finishLesson, goal, lesson } = await createWaitingGoal({
    page,
    userId: noProgressUser.id,
  });

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("button", { name: /^Writing lesson 1/u })).toBeVisible();

  const basics = page.getByRole("radio", { name: /^The basics/u });
  await basics.click();
  const tap = await page.evaluateHandle(createTap);
  await finishLesson();

  const start = page.getByRole("link", { exact: true, name: "Start lesson 1" });

  await expect(start).toBeVisible({ timeout: NEXT_CHECK_TIMEOUT_MS });
  await expect(basics).toBeChecked();

  // Made for the question's own buttons, so it doesn't open the lesson however late it lands.
  await start.evaluate(deliverTap, { afterMs: 500, tap });

  await expect(page).toHaveURL((url) => url.pathname === `/start/${goal.id}`);

  // Touching the question gives the bar back to it, with the answer still picked, by keyboard too.
  await basics.focus();
  await page.keyboard.press("Space");

  await expect(basics).toBeChecked();
  await expect(start).toBeHidden();

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "What do you want from it?" })).toBeVisible();

  await page.getByRole("link", { name: lesson.title }).click();

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
});

test("lesson 1 can start while the rest of the plan has stopped", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { events, finishLesson, goal, lesson } = await createWaitingGoal({
    answered: ALL_ANSWERED,
    page,
    userId: noProgressUser.id,
  });

  await finishLesson();
  events.push({ reason: "aiGenerationFailed", status: "error", step: "workflowError" });
  await page.goto(`/start/${goal.id}`);

  await page.getByRole("link", { exact: true, name: "Start lesson 1" }).click();

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
});

function isRead(response: Response) {
  return response.request().method() === "POST" && "next-action" in response.request().headers();
}

test("a lesson the run wrote before an answer moved lesson 1 is never offered", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { events, finishLesson, goal } = await createWaitingGoal({
    page,
    userId: noProgressUser.id,
  });

  // The run wrote the beginner lesson, then "I know it well" took it off the goal.
  await finishLesson();
  await prisma.goal.update({ data: { openingLessonId: null }, where: { id: goal.id } });

  const read = page.waitForResponse(isRead);
  await page.goto(`/start/${goal.id}`);
  await read;

  const start = page.getByRole("link", { exact: true, name: "Start lesson 1" });

  await expect(page.getByRole("button", { name: /^Getting lesson 1 ready/u })).toBeVisible();
  await expect(start).toHaveCount(0);

  const { lesson: advanced } = await playableLessonFixture({
    lesson: { title: "Arguing about birdsong" },
    steps: ["check"],
  });

  await prisma.goal.update({ data: { openingLessonId: advanced.id }, where: { id: goal.id } });

  events.push(
    {
      lessonId: advanced.id,
      lessonMinutes: advanced.estimatedMinutes,
      lessonTitle: advanced.title,
      status: "started",
      step: "writeFirstLesson",
    },
    { lessonId: advanced.id, status: "completed", step: "firstLessonReady" },
  );

  await pressArrived(start, { timeout: NEXT_CHECK_TIMEOUT_MS });

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${advanced.id}`);
});

test("lesson 1 that got ready while its reads failed is offered after Reconnect", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { events, finishLesson, goal, lesson } = await createWaitingGoal({
    page,
    userId: noProgressUser.id,
  });

  // The run ended without saying lesson 1 is ready, so only reading the goal can tell.
  events.push(
    { status: "completed", step: "createPlan" },
    { status: "completed", step: "goalReady" },
  );

  let failedReads = 0;

  await page.route(`**/start/${goal.id}`, async (route) => {
    const request = route.request();

    if (request.method() === "POST" && failedReads < 3) {
      failedReads += 1;
      await route.abort();
      return;
    }

    await route.continue();
  });

  await page.goto(`/start/${goal.id}`);

  const reconnect = page.getByRole("button", { exact: true, name: "Reconnect" });

  await expect(reconnect).toBeVisible({ timeout: NEXT_CHECK_TIMEOUT_MS });

  await finishLesson();
  await reconnect.click();

  await pressArrived(page.getByRole("link", { exact: true, name: "Start lesson 1" }));

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
});

/** The run ended without saying lesson 1 is ready, and the goal's first three reads fail. */
async function failFirstReads({
  events,
  goalId,
  page,
}: {
  events: StreamEvent[];
  goalId: string;
  page: Page;
}) {
  events.push(
    { status: "completed", step: "createPlan" },
    { status: "completed", step: "goalReady" },
  );

  let failedReads = 0;

  await page.route(`**/start/${goalId}`, async (route) => {
    if (route.request().method() === "POST" && failedReads < 3) {
      failedReads += 1;
      await route.abort();
      return;
    }

    await route.continue();
  });
}

test("lesson 1 that got ready while its reads failed is offered after Reconnect on a question, the plan already built", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { events, finishLesson, goal, lesson } = await createWaitingGoal({
    page,
    userId: noProgressUser.id,
  });

  await mapGoalSkills({ goalId: goal.id });
  await failFirstReads({ events, goalId: goal.id, page });
  await page.goto(`/start/${goal.id}`);

  const reconnect = page.getByRole("button", { exact: true, name: "Reconnect" });

  await expect(reconnect).toBeVisible({ timeout: NEXT_CHECK_TIMEOUT_MS });

  await finishLesson();
  await reconnect.click();

  await pressArrived(page.getByRole("link", { exact: true, name: "Start lesson 1" }));

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
});

test("lesson 1 that got ready while its reads failed is offered after Reconnect on the plan's wait", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { events, finishLesson, goal, lesson } = await createWaitingGoal({
    answered: ALL_ANSWERED,
    page,
    userId: noProgressUser.id,
  });

  // The plan's own reads run before the stream ends; lesson 1's start once it has.
  const planReads = new Set<string>();
  let streamOver = false;
  let failedReads = 0;

  await page.route(`**/start/${goal.id}`, async (route) => {
    const action = route.request().headers()["next-action"];

    if (action && !streamOver) {
      planReads.add(action);
    }

    if (action && streamOver && !planReads.has(action) && failedReads < 3) {
      failedReads += 1;
      await route.abort();
      return;
    }

    await route.continue();
  });

  await page.goto(`/start/${goal.id}`);

  await expect.poll(() => planReads.size).toBeGreaterThan(0);

  streamOver = true;

  events.push(
    { status: "completed", step: "createPlan" },
    { status: "completed", step: "goalReady" },
  );

  await mapGoalSkills({ goalId: goal.id });

  const reconnect = page.getByRole("button", { exact: true, name: "Reconnect" });

  await expect(reconnect).toBeVisible({ timeout: NEXT_CHECK_TIMEOUT_MS });

  expect(failedReads).toBe(3);

  await finishLesson();
  await reconnect.click();

  await pressArrived(page.getByRole("link", { exact: true, name: "Start lesson 1" }));

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
});

test("lesson 1's strip stops giving time when its estimate runs out, though the run's stream reconnects", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { events, goal } = await createWaitingGoal({ page, userId: noProgressUser.id });
  const [first] = events;

  // A course's lesson 1 usually takes 2 minutes: this run began 110 s ago.
  if (first) {
    first.at = Date.now() - 110_000;
  }

  let connections = 0;

  page.on("request", (request) => {
    if (request.url().includes("/events")) {
      connections += 1;
    }
  });

  await page.goto(`/start/${goal.id}`);

  const strip = page.locator('[data-slot="wait-strip"]').first();

  await expect(strip.getByText("Writing lesson 1")).toBeVisible();
  await expect(strip.getByText(/^about /u)).toBeVisible();

  const opened = connections;

  await expect(strip.getByText(/^about /u)).toBeHidden({ timeout: NEXT_CHECK_TIMEOUT_MS });

  expect(connections).toBeGreaterThan(opened);
});

test("Continue right after Back goes on, since Back is no tap on the question's bar", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { goal } = await createWaitingGoal({ page, userId: noProgressUser.id });

  await page.goto(`/start/${goal.id}`);
  await page.getByRole("radio", { name: /^The basics/u }).click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  const purpose = page.getByRole("heading", { name: "What do you want from it?" });

  await expect(purpose).toBeVisible();

  await page
    .getByRole("button", { name: /^Back/u })
    .first()
    .evaluate(deliverTap, { afterMs: 0, tap: await page.evaluateHandle(createTap) });

  await expect(page.getByRole("radio", { name: /^The basics/u })).toBeChecked();

  await page
    .getByRole("button", { exact: true, name: "Continue" })
    .evaluate(deliverTap, { afterMs: 0, tap: await page.evaluateHandle(createTap) });

  await expect(purpose).toBeVisible();
});

test("finishing lesson 1 leads to the plan with no question before it, and Tailor my plan asks what's left", async ({
  browser,
}) => {
  const { goal, lesson, user } = await createStudySet({
    goal: { details: { answered: ["level"] }, planRevealedAt: null },
  });

  await prisma.goal.update({ data: { openingLessonId: lesson.id }, where: { id: goal.id } });

  const page = await openAs(browser, user);

  // The learner saw the question first, so coming back must not show it again from memory.
  await page.goto(`/start/${goal.id}`);

  await expect(page.getByRole("heading", { name: "What do you want from it?" })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Start lesson 1" }).click();
  const see = page.getByRole("link", { exact: true, name: "See plan" });
  await finishTo(page, see);
  await see.click();

  await expect(page.getByRole("heading", { level: 1, name: "Your plan is ready" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What do you want from it?" })).toBeHidden();

  await page.getByRole("button", { name: "Tailor my plan" }).click();

  await expect(page.getByRole("heading", { name: "What do you want from it?" })).toBeVisible();

  await page.context().close();
});

test("a lesson tried while lesson 1 is written counts for the goal and ends on lesson 1", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const [{ finishLesson, goal, lesson }, { lesson: tried }] = await Promise.all([
    createWaitingGoal({ page, userId: noProgressUser.id }),
    playableLessonFixture({ steps: ["check"] }),
  ]);

  await page.goto(`/learn/${tried.id}?from=${encodeURIComponent(`/start/${goal.id}`)}`);
  await finishTo(page, page.getByRole("button", { name: /^Writing lesson 1/u }));

  await expect
    .poll(() => prisma.learningEvent.count({ where: { goalId: goal.id, kind: "lesson" } }))
    .toBeGreaterThan(0);

  await finishLesson();

  await pressArrived(page.getByRole("link", { exact: true, name: "Start" }), {
    timeout: NEXT_CHECK_TIMEOUT_MS,
  });

  await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);
});

/** `someone else's wait`: the link of a lesson another learner tried during theirs, shared. */
for (const place of ["the home page", "someone else's wait"]) {
  test(`a visitor who tried a lesson from ${place} goes on to a plan for something else`, async ({
    noProgressUser,
    page,
  }) => {
    await ensureGuest(page);

    const [{ lesson }, other] = await Promise.all([
      playableLessonFixture({ steps: ["check"] }),
      goalFixture({ userId: noProgressUser.id }),
    ]);

    const from = place === "the home page" ? "/" : `/start/${other.id}`;
    await page.goto(`/learn/${lesson.id}?from=${encodeURIComponent(from)}`);
    const another = page.getByRole("link", { exact: true, name: "Learn something else" });
    await finishTo(page, another);
    await another.click();

    await expect(page).toHaveURL(/\/start$/u);
    await expect(page.getByRole("heading", { name: "What’s your goal?" })).toBeVisible();
  });
}

test("a plan that gets ready waits for the learner to open it", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await goalFixture({
    details: { answered: ALL_ANSWERED },
    planRevealedAt: null,
    prompt: `learn birdsong ${randomUUID()}`,
    title: "Learn birdsong",
    userId: noProgressUser.id,
  });

  await prisma.plan.create({ data: { goalId: goal.id } });
  await page.goto(`/start/${goal.id}`);

  await expect(page.getByText("Getting lesson 1 ready")).toBeVisible();

  await mapGoalSkills({ goalId: goal.id });

  await pressArrived(page.getByRole("button", { exact: true, name: "See plan" }), {
    timeout: NEXT_CHECK_TIMEOUT_MS,
  });

  await expect(planReveal(page)).toBeVisible();
});
