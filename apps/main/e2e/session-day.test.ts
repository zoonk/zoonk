import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { pressAnswerKey } from "./answer-key";
import { type Page, expect, test } from "./fixtures";
import { type StreamEvent, confirmLessonWriter, followRun } from "./generation-run";
import { holdActionAnswer } from "./held-action";
import {
  answerRight,
  createStudyDay,
  openAs,
  pressThrough,
  pressUntil,
  waitForLessonStart,
  writeStudyLesson,
} from "./study-day";

const WAITING_CHECK_MS = 5000;

const LEFT_OPEN_MS = 11 * 60_000;

async function expectMoment(page: Page, title: string) {
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

/**
 * A finished task's story ends on Up next, whose menu holds "Stop for today" once the day has begun.
 * Continue is clicked, since Enter there would press Up next's Start once it stands in its place.
 */
async function continueToUpNext(page: Page) {
  const menu = page.getByRole("button", { name: /^More options for/u });

  await pressThrough(
    page,
    () => page.getByRole("button", { name: /^Continue/u }).click({ timeout: 1000 }),
    menu,
  );

  return menu;
}

/** The day's end shows its screens one at a time, and the last one holds Finish. */
async function continueToFinish(page: Page) {
  const finish = page.getByRole("link", { name: "Finish" });
  await pressThrough(page, () => page.keyboard.press("Enter"), finish);
  return finish;
}

async function acceptLessonWriting(page: Page) {
  const runId = `e2e-session-lesson-${randomUUID()}`;
  const asked: string[] = [];

  await followRun({ events: [], page, runId });

  await page.route("**/v1/library/lessons/*/generations", async (route) => {
    asked.push(route.request().method());
    await route.fulfill({ json: { generationId: runId, status: "generating" }, status: 202 });
  });

  return { asked, runId };
}

function dayBefore(date: Date | null): Date | null {
  return date && new Date(date.getTime() - MS_PER_DAY);
}

/**
 * Records each time the text appears or goes, however briefly, from now on: `[true, false]` is one
 * screen that showed it and then went on. Soft navigations keep the page, so it records across them.
 */
async function recordText(page: Page, text: string) {
  await page.evaluate((watched) => {
    const seen: boolean[] = [];

    const note = () => {
      const shown = document.body.innerText.includes(watched);

      if (seen.at(-1) !== shown) {
        seen.push(shown);
      }
    };

    note();

    new MutationObserver(note).observe(document.body, {
      characterData: true,
      childList: true,
      subtree: true,
    });

    Object.assign(globalThis, { [`seen:${watched}`]: seen });
  }, text);

  return () =>
    page.evaluate((watched) => Reflect.get(globalThis, `seen:${watched}`) as boolean[], text);
}

/** The day ends for the server: its date and every moment in it move back a day, past the hour a day carries over. */
async function moveDayBack(sessionId: string) {
  const session = await prisma.studySession.findUniqueOrThrow({
    include: { blocks: true },
    where: { id: sessionId },
  });

  await prisma.$transaction([
    prisma.studySession.update({
      data: {
        endedAt: dayBefore(session.endedAt),
        localDate: new Date(session.localDate.getTime() - MS_PER_DAY),
        startedAt: dayBefore(session.startedAt),
      },
      where: { id: sessionId },
    }),
    ...session.blocks.map((block) =>
      prisma.studySessionBlock.update({
        data: { completedAt: dayBefore(block.completedAt), startedAt: dayBefore(block.startedAt) },
        where: { id: block.id },
      }),
    ),
  ]);
}

async function createFirstWeekDay() {
  const day = await createStudyDay();
  const skill = await skillFixture({ name: `Ratios ${randomUUID()}` });

  const [item, review] = await Promise.all([
    itemFixture({ content: choiceItemContent(`Placement: ${randomUUID()}?`), skillId: skill.id }),
    prisma.studySessionBlock.findFirstOrThrow({
      where: { kind: "review", sessionId: day.session.id },
    }),
  ]);

  const payload = isJsonObject(review.payload) ? review.payload : {};

  await prisma.studySessionBlock.update({
    data: { payload: { ...payload, placementItemIds: [item.id] } },
    where: { id: review.id },
  });

  return { ...day, placementItemId: item.id };
}

/** Today opens a question block on its intro, which waits for the learner's Start. */
async function startFromIntro(page: Page) {
  await expect(page).toHaveURL((url) => url.pathname === "/session");

  // Enter is a page shortcut, whose listener attaches only after the page hydrates.
  await pressUntil(
    () => page.keyboard.press("Enter"),
    page.getByRole("main").getByRole("button", { exact: true, name: "Start" }),
    { visible: false },
  );
}

async function answerPlacement(page: Page) {
  await expect(page).toHaveURL((url) => url.pathname === "/session");
  await expect(page.getByRole("heading", { name: /^Placement:/u })).toBeVisible();

  await page.getByRole("button", { name: "I don't know yet" }).click();

  await expect(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

  await page.keyboard.press("Enter");
}

async function playCapsules(page: Page) {
  await answerRight(page, /^Capsule one/u);
  await answerRight(page, /^Capsule two/u);
}

async function completeLessonCheck(page: Page, started: Promise<unknown>) {
  await expect(page.getByText('What does the electron "cloud" show?')).toBeVisible();

  const right = page.getByRole("radio", { name: "Where the electron is most likely to be found" });
  await pressAnswerKey(page, right);

  await expect(right).toBeChecked();

  await page.keyboard.press("Enter");

  await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

  await started;
  await page.keyboard.press("Enter");

  await expectMoment(page, "Lesson complete");
}

async function finishLesson(page: Page, started: Promise<unknown>) {
  await expect(page).toHaveURL(/\/learn\/[\w-]+\?session=[\w-]+(?:&block=[\w-]+)?$/u);

  await completeLessonCheck(page, started);
}

async function playLesson(page: Page, started: Promise<unknown>) {
  await finishLesson(page, started);

  await continueToUpNext(page);

  await pressUntil(
    () => page.keyboard.press("Enter"),
    page.getByRole("heading", { name: /^Practice one/u }),
  );
}

async function replayFromToday(page: Page, lesson: { id: string; title: string }) {
  await page.getByRole("button", { name: /^\d+ done/u }).click();
  const started = waitForLessonStart(page, lesson.id);
  await page.getByRole("link", { name: `${lesson.title}, done` }).click();

  await expect(page).toHaveURL(new RegExp(`/learn/${lesson.id}\\?from=%2Ftoday$`, "u"));

  await completeLessonCheck(page, started);
  await page.getByRole("link", { name: /^Continue/u }).click();

  await expect(page).toHaveURL(/\/today$/u);

  await page.getByRole("link", { name: "Completed lessons" }).click();

  await expect(page.getByRole("main").getByRole("link", { name: lesson.title })).toHaveAttribute(
    "href",
    `/learn/${lesson.id}?from=%2Fcompleted-lessons`,
  );
}

async function playPractice(page: Page) {
  await expect(page).toHaveURL((url) => url.pathname === "/session");

  await answerRight(page, /^Practice one/u);
  await answerRight(page, /^Practice two/u);
  await expectMoment(page, "Practice complete");

  await expect(page.getByRole("button", { name: /^Continue/u })).toBeVisible();

  await pressThrough(
    page,
    () => page.keyboard.press("Enter"),
    page.getByRole("heading", { level: 1, name: "Done for today" }),
  );
}

test("reopening a fully answered block waits for Finish before completing the session", async ({
  browser,
}) => {
  const { session, user } = await createStudyDay({ reviewDone: true });

  const block = await prisma.studySessionBlock.findFirstOrThrow({
    where: { kind: "practice", sessionId: session.id },
  });

  const payload = block.payload as { itemIds: string[] };

  await Promise.all([
    prisma.studySessionBlock.updateMany({
      data: { status: "completed" },
      where: { kind: "learn", sessionId: session.id },
    }),
    prisma.studySessionBlock.update({
      data: { startedAt: new Date(), status: "active" },
      where: { id: block.id },
    }),
    ...payload.itemIds.map((itemId) =>
      attemptFixture({ itemId, studySessionId: session.id, userId: user.id }),
    ),
  ]);

  const page = await openAs(browser, user);
  await page.goto("/session");

  await expect(page.getByRole("button", { exact: true, name: "Finish" })).toBeVisible();

  await expect(
    prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
  ).resolves.toMatchObject({ status: "active" });

  await page.reload();

  const finish = page.getByRole("button", { exact: true, name: "Finish" });

  await expect(finish).toBeVisible();

  await expect(
    prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
  ).resolves.toMatchObject({ status: "active" });

  // Enter is a page shortcut, whose listener attaches only after the page hydrates.
  await pressUntil(() => page.keyboard.press("Enter"), finish, { visible: false });

  await expect
    .poll(async () => {
      const saved = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
      return saved.status;
    })
    .toBe("completed");

  await page.context().close();
});

test.describe("Today's session", () => {
  test("plays a full day by keyboard: placement, capsules, the lesson, practice, the summary and the lesson again", async ({
    browser,
  }) => {
    const { lesson, user } = await createFirstWeekDay();
    const page = await openAs(browser, user);
    await page.goto("/today");

    const start = page.getByRole("button", { name: /^Start/u });
    await expectHydrated(start);
    await start.press("Enter");
    await startFromIntro(page);
    await answerPlacement(page);

    await playCapsules(page);
    await expectMoment(page, "Review complete");
    const started = waitForLessonStart(page, lesson.id);
    await continueToUpNext(page);

    await pressUntil(
      () => page.keyboard.press("Enter"),
      page.getByText('What does the electron "cloud" show?'),
    );

    await finishLesson(page, started);
    const menu = await continueToUpNext(page);
    const next = page.getByRole("button", { exact: true, name: "Start" });
    await expectHydrated(next);

    await holdActionAnswer(page, "/learn/*", {
      start: () => next.click(),
      whileHeld: async () => {
        await menu.click();

        await expect(page.getByRole("menuitem", { name: "Stop for today" })).toBeDisabled();

        await page.keyboard.press("Escape");
      },
    });

    await expect(page.getByRole("heading", { name: /^Practice one/u })).toBeVisible();

    await playPractice(page);

    await continueToFinish(page);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/today$/u);

    await replayFromToday(page, lesson);
    await page.context().close();
  });

  test("stops early, resumes from Today, and shows the finished day once", async ({ browser }) => {
    const { lesson, session, user } = await createStudyDay();
    const page = await openAs(browser, user);
    await page.goto("/today");

    const start = page.getByRole("button", { name: /^Start/u });
    await expectHydrated(start);
    await start.press("Enter");
    await startFromIntro(page);
    await playCapsules(page);
    await expectMoment(page, "Review complete");
    const menu = await continueToUpNext(page);

    await expect(page.getByRole("button", { name: "Stop for today" })).toHaveCount(0);

    await pressUntil(
      async () => {
        await menu.click({ timeout: 1000 });
        await page.getByRole("menuitem", { name: "Stop for today" }).click({ timeout: 1000 });
      },
      page.getByRole("heading", { level: 1, name: "Done for now" }),
    );

    const blocks = await prisma.studySessionBlock.findMany({
      orderBy: { position: "asc" },
      where: { sessionId: session.id },
    });

    expect(blocks.map((block) => block.status)).toStrictEqual(["completed", "pending", "pending"]);

    await page.getByRole("link", { name: "Finish" }).click();

    await expect(page).toHaveURL(/\/today$/u);

    const started = waitForLessonStart(page, lesson.id);

    await page
      .getByRole("button", { name: /^Continue/u })
      .or(page.getByRole("link", { name: /^Continue/u }))
      .click();

    await playLesson(page, started);
    await playPractice(page);
    await continueToFinish(page);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/today$/u);

    await page.goto("/session");

    await expect(page).toHaveURL(/\/today$/u);

    await page.context().close();
  });

  test("a lesson nobody asked for shows its Start, and only the tap asks for it", async ({
    browser,
  }) => {
    const { user } = await createStudyDay({ reviewDone: true, writtenLesson: false });
    const page = await openAs(browser, user);
    const { asked, runId } = await acceptLessonWriting(page);
    const writing = page.getByRole("list", { name: "Writing your lesson" });

    await page.goto("/session");
    const start = page.getByRole("main").getByRole("button", { exact: true, name: "Start" });

    await expect(start).toBeEnabled();
    await expect(writing).toHaveCount(0);

    await page.waitForLoadState("networkidle");

    expect(asked).toStrictEqual([]);

    await start.click();

    await expect(writing).toBeVisible();
    await expect(page).toHaveURL((url) => url.searchParams.get("generation") === runId);
    expect(asked).toStrictEqual(["POST"]);

    await page.reload();

    await expect(writing).toBeVisible();
    await expect(start).toHaveCount(0);
    expect(asked).toStrictEqual(["POST"]);

    await page.context().close();
  });

  test("a lesson whose writing failed checks only its readiness, and Try again follows its run", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudyDay({ reviewDone: true, writtenLesson: false });
    await prisma.lesson.update({ data: { contentStatus: "failed" }, where: { id: lesson.id } });

    const page = await openAs(browser, user);
    const { asked, runId } = await acceptLessonWriting(page);
    const reads = { readiness: 0, session: 0 };

    page.on("request", (request) => {
      const url = new URL(request.url());
      const headers = request.headers();

      if (url.pathname.endsWith(`/v1/library/lessons/${lesson.id}/readiness`)) {
        reads.readiness += 1;
      }

      if (url.pathname === "/session" && headers.rsc && !headers["next-router-prefetch"]) {
        reads.session += 1;
      }
    });

    await page.clock.install();
    await page.goto("/session");
    const retry = page.getByRole("button", { name: "Try again" });

    await expect(page.getByText("This lesson didn't finish writing.")).toBeVisible();

    await expectHydrated(retry);

    // Each check sets its next one once its read answers, so the clock moves until two have run.
    await expect(async () => {
      await page.clock.runFor(WAITING_CHECK_MS);

      expect(reads.readiness).toBeGreaterThanOrEqual(2);
    }).toPass({ timeout: 10_000 });

    expect(reads.session).toBe(0);

    // A screen left open keeps checking, so a retry from another device still reaches it.
    const before = reads.readiness;
    await page.clock.fastForward(LEFT_OPEN_MS);

    await expect(async () => {
      await page.clock.runFor(WAITING_CHECK_MS);

      expect(reads.readiness).toBeGreaterThanOrEqual(before + 2);
    }).toPass({ timeout: 10_000 });

    const [ready, failure] = await Promise.all([
      recordText(page, "Your lesson is ready."),
      recordText(page, "This lesson didn't finish writing."),
    ]);

    await retry.click();

    await expect(page).toHaveURL((url) => url.searchParams.get("generation") === runId);
    expect(asked).toStrictEqual(["POST"]);

    await expect(page.getByRole("list", { name: "Writing your lesson" })).toBeVisible();
    await expect(retry).toHaveCount(0);
    expect(await ready()).toStrictEqual([false]);
    expect(await failure()).toStrictEqual([true, false]);

    await page.context().close();
  });

  test("a session left open after its day ended sends Try again to Today", async ({ browser }) => {
    const { lesson, session, user } = await createStudyDay({
      reviewDone: true,
      writtenLesson: false,
    });

    const [block] = await Promise.all([
      prisma.studySessionBlock.findFirstOrThrow({
        where: { lessonId: lesson.id, sessionId: session.id },
      }),
      prisma.lesson.update({ data: { contentStatus: "failed" }, where: { id: lesson.id } }),
      moveDayBack(session.id),
    ]);

    const page = await openAs(browser, user);
    const { asked } = await acceptLessonWriting(page);

    await page.goto(`/session?block=${block.id}`);
    const retry = page.getByRole("button", { name: "Try again" });

    await expect(page.getByText("This lesson didn't finish writing.")).toBeVisible();

    await expectHydrated(retry);
    const ready = await recordText(page, "Your lesson is ready.");

    await retry.click();

    await expect(page).toHaveURL(/\/today$/u);
    expect(asked).toStrictEqual([]);
    expect(await ready()).toStrictEqual([false]);

    await page.context().close();
  });

  test("shows the lesson's writing as it happens and offers it once written", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudyDay({ reviewDone: true, writtenLesson: false });

    const runId = `e2e-session-lesson-${randomUUID()}`;

    const events: StreamEvent[] = [
      { entityId: lesson.id, status: "started", step: "planLesson" },
      { entityId: lesson.id, status: "completed", step: "planLesson" },
      { entityId: lesson.id, status: "started", step: "writeLesson" },
    ];

    await prisma.lesson.update({
      data: { contentRunId: runId, contentStatus: "running" },
      where: { id: lesson.id },
    });

    const page = await openAs(browser, user);
    await followRun({ events, page, runId });
    await confirmLessonWriter({ lessonId: lesson.id, page, runId });
    await page.goto("/session");

    await expect(page.getByRole("list", { name: "Writing your lesson" })).toBeVisible();

    await expect(
      page.getByRole("list", { name: "Writing your lesson" }).getByRole("listitem"),
    ).toHaveText([
      /^Planning the lesson, done/u,
      /^Writing the lesson, in progress/u,
      /^Highlighting the key ideas, not started yet/u,
      /^Drawing the pictures, not started yet/u,
    ]);

    await writeStudyLesson(lesson.id);
    events.push({ entityId: lesson.id, status: "completed", step: "lessonReady" });

    await expect(
      page.getByRole("status").filter({ hasText: "Your lesson is ready." }),
    ).toBeVisible();

    await expect(page).toHaveURL(/\/session/u);

    await page.getByRole("main").getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page).toHaveURL(new RegExp(`/learn/${lesson.id}\\?session=`, "u"));

    await page.context().close();
  });
});
