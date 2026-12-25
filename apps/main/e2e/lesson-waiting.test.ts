import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import { confirmLessonWriter } from "./lesson-writer";
import { openAs } from "./study-flow";

/** Another local server may be listening on the E2E API port, so the request fails on purpose. */
async function failLessonWriting(page: Page) {
  await page.route("**/v1/library/lessons/*/generations", (route) => route.abort());
}

async function answerLessonWriting(page: Page, runs: { events: object[]; id: string }[]) {
  const asked: string[] = [];

  await page.route("**/v1/library/lessons/*/generations", async (route) => {
    const run = runs[Math.min(asked.length, runs.length - 1)];
    asked.push(run?.id ?? "");
    await route.fulfill({ json: { generationId: run?.id, status: "generating" }, status: 202 });
  });

  await Promise.all(
    runs.flatMap((run) => [
      page.route(`**/v1/generations/${run.id}/events**`, (route) =>
        route.fulfill({
          body: run.events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
          contentType: "text/event-stream",
          status: 200,
        }),
      ),
      page.route(`**/v1/generations/${run.id}`, (route) =>
        route.fulfill({ json: { id: run.id, status: "running" }, status: 200 }),
      ),
    ]),
  );

  return asked;
}

/** A page read again without a tap: `router.refresh()`, not a link's prefetch. */
function countPageReads(page: Page, lessonId: string) {
  const reads: string[] = [];

  page.on("request", (sent) => {
    const headers = sent.headers();

    if (
      new URL(sent.url()).pathname === `/learn/${lessonId}` &&
      headers.rsc &&
      !headers["next-router-prefetch"]
    ) {
      reads.push(sent.url());
    }
  });

  return reads;
}

/** Each time the page asks whether the lesson is written. */
function countReadinessReads(page: Page, lessonId: string) {
  const reads: string[] = [];

  page.on("request", (sent) => {
    if (sent.method() === "GET" && sent.url().endsWith(`/lessons/${lessonId}/readiness`)) {
      reads.push(sent.url());
    }
  });

  return reads;
}

function lessonStep(step: string, status: "completed" | "error" | "started") {
  return { entityId: "lesson", status, step };
}

async function createWaitingLearner() {
  const [user, unwritten, written] = await Promise.all([
    createE2EUser(getBaseURL()),
    libraryLessonFixture({ title: `Compound interest ${uniqueTag(6)}` }),
    playableLessonFixture({ lesson: { title: `Simple interest ${uniqueTag(6)}` } }),
  ]);

  const goal = await goalFixture({ timezone: "UTC", userId: user.id });

  await Promise.all([
    planFixture({
      goalId: goal.id,
      items: [unwritten, written.lesson].map((lesson) => ({ lessonId: lesson.id })),
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  return { goal, unwritten, user, written: written.lesson };
}

/** As the API's workflows do: from another app, whose cache revalidation never reaches this one. */
async function writeLessonElsewhere(lessonId: string) {
  await Promise.all([
    libraryStepFixture({
      content: playableStepContent.explanation,
      kind: "explanation",
      lessonId,
      position: 0,
    }),
    libraryStepFixture({
      content: playableStepContent.check,
      kind: "check",
      lessonId,
      position: 1,
    }),
  ]);

  await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lessonId } });
}

test("loading an unwritten lesson asks for nothing, and it opens once another app writes it, though this app saw it unwritten", async ({
  userWithoutProgress: page,
}) => {
  const unwritten = await libraryLessonFixture({ title: `Electron clouds ${uniqueTag(6)}` });

  const start = page.getByRole("button", { name: "Prepare" });
  const asked: string[] = [];

  page.on("request", (request) => {
    if (request.url().includes("/generations")) {
      asked.push(request.url());
    }
  });

  await failLessonWriting(page);

  await page.goto(`/learn/${unwritten.id}`);

  await expect(page.getByText("This lesson isn’t ready yet")).toBeVisible();
  await expect(start).toBeVisible();

  await page.reload();

  await expect(start).toBeVisible();
  expect(asked).toStrictEqual([]);

  await start.click();

  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await writeLessonElsewhere(unwritten.id);
  await page.reload();

  await expect(page.getByText("A cloud, not a little ball")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeHidden();
});

test.describe("A lesson still being written", () => {
  test("follows the writing live and opens the lesson on its own", async ({ browser }) => {
    const { unwritten, user } = await createWaitingLearner();
    const page = await openAs(browser, user);

    const events = [
      lessonStep("planLesson", "started"),
      lessonStep("planLesson", "completed"),
      lessonStep("writeLesson", "started"),
      lessonStep("writeLesson", "completed"),
      lessonStep("markLesson", "started"),
      lessonStep("drawPictures", "started"),
      lessonStep("markLesson", "completed"),
    ];

    const runId = `e2e-lesson-${randomUUID()}`;

    await prisma.lesson.update({
      data: { contentRunId: runId, contentStatus: "running" },
      where: { id: unwritten.id },
    });

    const asked = await answerLessonWriting(page, [{ events, id: runId }]);
    await confirmLessonWriter({ lessonId: unwritten.id, page, runId });
    await page.goto(`/learn/${unwritten.id}`);

    const heading = page.getByRole("heading", { level: 1 });

    await expect(page.getByRole("progressbar", { name: "Writing your lesson" })).toBeVisible();
    await expect(heading).toHaveText("Getting your lesson ready");
    expect(asked).toStrictEqual([]);

    await expect(
      page.getByRole("status").filter({ hasText: "Drawing the pictures" }),
    ).toBeAttached();

    await writeLessonElsewhere(unwritten.id);
    events.push(lessonStep("lessonReady", "completed"));

    await expect(page.getByText("A cloud, not a little ball")).toBeVisible();
    await expect(heading).toHaveText(unwritten.title);

    await page.context().close();
  });

  test("lesson 1's own wait tells a screen reader once lesson 1 is ready", async ({ browser }) => {
    const { goal, unwritten, user } = await createWaitingLearner();
    const page = await openAs(browser, user);
    const runId = `e2e-lesson-${randomUUID()}`;
    const events = [lessonStep("writeLesson", "started")];

    await Promise.all([
      prisma.goal.update({ data: { openingLessonId: unwritten.id }, where: { id: goal.id } }),
      prisma.lesson.update({
        data: { contentRunId: runId, contentStatus: "running" },
        where: { id: unwritten.id },
      }),
    ]);

    await answerLessonWriting(page, [{ events, id: runId }]);
    await confirmLessonWriter({ lessonId: unwritten.id, page, runId });
    await page.goto(`/learn/${unwritten.id}`);

    const announced = page.getByRole("status").filter({ hasText: "Lesson 1 is ready" });

    await expect(page.getByText("Writing lesson 1")).toBeVisible();
    await expect(announced).toHaveCount(0);

    await writeLessonElsewhere(unwritten.id);
    events.push(lessonStep("lessonReady", "completed"));

    await expect(page.getByRole("button", { name: /^Start/u })).toBeVisible();
    await expect(announced).toBeAttached();

    await page.context().close();
  });

  test("a run that writes nothing offers another try without asking on, and a retry here or on another device is followed", async ({
    browser,
  }) => {
    const { unwritten, user, written } = await createWaitingLearner();
    const page = await openAs(browser, user);
    const reads = countReadinessReads(page, unwritten.id);

    const stoppedRun = `e2e-lesson-${randomUUID()}`;
    const otherDevicesRun = `e2e-lesson-${randomUUID()}`;
    const retriedRun = `e2e-lesson-${randomUUID()}`;
    const writing = [lessonStep("planLesson", "completed"), lessonStep("writeLesson", "started")];

    const asked = await answerLessonWriting(page, [
      { events: [lessonStep("workflowError", "error")], id: stoppedRun },
      { events: writing, id: retriedRun },
    ]);

    await followRun({ events: writing, page, runId: otherDevicesRun });
    const setWriter = await confirmLessonWriter({ lessonId: unwritten.id, page, runId: null });

    await page.clock.install();
    await page.goto(`/learn/${unwritten.id}`);
    await page.getByRole("button", { name: "Prepare" }).click();

    const stopped = page.getByRole("heading", {
      level: 1,
      name: "We couldn’t get this lesson ready",
    });

    const progress = page.getByRole("status").filter({ hasText: "Writing the lesson" });

    await expect(stopped).toBeVisible();

    await expect(page.getByRole("link", { name: written.title })).toHaveAttribute(
      "href",
      new RegExp(`/learn/${written.id}$`, "u"),
    );

    const answered = reads.length;
    await page.clock.runFor(60_000);

    expect(reads).toHaveLength(answered);

    setWriter(otherDevicesRun);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

    await expect(progress).toBeAttached();
    await expect(stopped).toBeHidden();

    setWriter(null);
    await page.clock.runFor(5000);

    await expect(stopped).toBeVisible();

    setWriter(retriedRun);
    await page.getByRole("button", { name: "Try again" }).click();

    await expect(progress).toBeAttached();
    await expect(stopped).toBeHidden();
    expect(asked).toHaveLength(2);

    await page.context().close();
  });

  test("a link that names an old run offers the lesson, signed in or not, and waits for nothing", async ({
    browser,
    page: visitor,
  }) => {
    const { unwritten, user } = await createWaitingLearner();
    const learner = await openAs(browser, user);

    await Promise.all(
      [learner, visitor].map(async (page) => {
        const reads = countReadinessReads(page, unwritten.id);

        await page.clock.install();
        await page.goto(`/learn/${unwritten.id}?generation=e2e-lesson-${randomUUID()}`);

        await expect(page.getByRole("button", { name: "Prepare" })).toBeVisible();

        await page.clock.runFor(60_000);

        expect(reads).toStrictEqual([]);
      }),
    );

    await learner.context().close();
  });

  test("a set-aside lesson says so and isn't read again", async ({ browser }) => {
    const { unwritten, user } = await createWaitingLearner();

    await prisma.lesson.update({
      data: { contentStatus: "failed", setAsideAt: new Date() },
      where: { id: unwritten.id },
    });

    const page = await openAs(browser, user);
    const pageReads = countPageReads(page, unwritten.id);

    await page.clock.install();
    await page.goto(`/learn/${unwritten.id}`);

    await expect(page.getByText("This lesson isn’t available")).toBeVisible();

    await page.clock.runFor(15_000);

    expect(pageReads).toStrictEqual([]);

    await page.context().close();
  });

  test("a visitor who starts it becomes a guest and gets it written", async ({ page }) => {
    const unwritten = await libraryLessonFixture({
      title: `Continuous compounding ${uniqueTag(6)}`,
    });

    const writeRequests: string[] = [];

    page.on("request", (sent) => {
      if (sent.method() === "POST" && sent.url().includes("/generations")) {
        writeRequests.push(sent.url());
      }
    });

    await failLessonWriting(page);
    await page.goto(`/learn/${unwritten.id}`);

    await expect(page.getByText(unwritten.title, { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This lesson isn’t ready yet");

    const start = page.getByRole("button", { name: "Prepare" });

    await expect(start).toBeVisible();

    const before = await page.request.get("/api/auth/get-session");

    expect(await before.json()).toBeNull();
    expect(writeRequests).toStrictEqual([]);

    await start.click();

    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(writeRequests).toHaveLength(1);

    const session = await page.request.get("/api/auth/get-session");

    expect(await session.json()).toMatchObject({ user: { isAnonymous: true } });
  });
});
