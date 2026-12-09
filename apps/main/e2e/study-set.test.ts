import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { pressAnswerKey } from "./answer-key";
import { type Page, expect, test } from "./fixtures";
import { type StreamEvent, confirmLessonWriter, followRun } from "./generation-run";
import {
  answerRight,
  openAs,
  pressThrough,
  pressUntil,
  waitForLessonStart,
  writeStudyLesson,
} from "./study-day";
import { createStudySet } from "./study-set";

const LESSON_QUESTION = 'What does the electron "cloud" show?';

function storyTitle(page: Page, title: string) {
  return page.getByRole("heading", { exact: true, level: 1, name: title });
}

/**
 * A finished task's story up to the screen named `title`. Its button is clicked, since Enter would
 * press Up next's Start once it stands in its place.
 */
async function goOnTo(page: Page, title: string) {
  const onward = page
    .getByRole("button", { exact: true, name: "Not now" })
    .or(page.getByRole("button", { name: /^Continue/u }));

  await pressThrough(page, () => onward.click({ timeout: 1000 }), storyTitle(page, title));
}

/** Enter is a page shortcut, whose listener attaches only after the screen hydrates. */
async function startWithEnter(page: Page, question: RegExp | string) {
  await pressUntil(() => page.keyboard.press("Enter"), page.getByText(question));
}

async function playLesson(page: Page, started: Promise<unknown>) {
  const right = page.getByRole("radio", { name: "Where the electron is most likely to be found" });
  await pressAnswerKey(page, right);

  await expect(right).toBeChecked();

  await page.keyboard.press("Enter");

  await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

  await started;
  await page.keyboard.press("Enter");

  await expect(storyTitle(page, "Lesson complete")).toBeVisible();
}

async function readRunId(lessonId: string) {
  const { contentRunId } = await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId } });
  return contentRunId;
}

/** The learner's goal with its first set done, so the second set's practice is what a test reaches. */
async function finishFirstSet(page: Page, lessonId: string) {
  const started = waitForLessonStart(page, lessonId);
  await page.goto("/today");
  await startWithEnter(page, LESSON_QUESTION);
  await playLesson(page, started);
  await goOnTo(page, "Percentages");
  await goOnTo(page, "Reading a ratio");
}

async function reachPractice(page: Page, lessonId: string) {
  const started = waitForLessonStart(page, lessonId);
  await startWithEnter(page, LESSON_QUESTION);
  await playLesson(page, started);
  await goOnTo(page, "Practice");
}

test.describe("A set of lessons", () => {
  test("plays by keyboard from Today through two sets, and Today opens on the third", async ({
    browser,
  }) => {
    const { lesson, secondLesson, user } = await createStudySet();
    const page = await openAs(browser, user);

    await finishFirstSet(page, lesson.id);
    await reachPractice(page, secondLesson.id);

    await startWithEnter(page, /^Ratios: /u);
    await answerRight(page, /^Ratios: /u);
    await answerRight(page, /^Ratios: /u);

    await expect(storyTitle(page, "Practice complete")).toBeVisible();

    await goOnTo(page, "Ratios");
    await goOnTo(page, "Finding the average");
    await page.getByRole("link", { name: "Leave" }).click();

    await expect(page).toHaveURL(/\/today$/u);
    await expect(page.getByRole("heading", { level: 2, name: "Averages" })).toBeVisible();

    await page.context().close();
  });

  test("a reload keeps an answered practice waiting for Finish", async ({ browser }) => {
    const { goal, lesson, secondLesson, user } = await createStudySet();
    const page = await openAs(browser, user);

    await finishFirstSet(page, lesson.id);
    await reachPractice(page, secondLesson.id);
    await startWithEnter(page, /^Ratios: /u);

    const block = await prisma.studySessionBlock.findFirstOrThrow({
      where: { kind: "practice", session: { goalId: goal.id } },
    });

    const { itemIds } = block.payload as { itemIds: string[] };

    await Promise.all(
      itemIds.map((itemId) =>
        attemptFixture({ itemId, studySessionId: block.sessionId, userId: user.id }),
      ),
    );

    await page.reload();

    const finish = page.getByRole("button", { exact: true, name: "Finish" });

    await expect(finish).toBeVisible();

    const readStatus = async () => {
      const saved = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
      return saved.status;
    };

    expect(await readStatus()).toBe("active");

    await pressUntil(() => page.keyboard.press("Enter"), finish, { visible: false });

    await expect.poll(readStatus).toBe("completed");

    await page.context().close();
  });

  test("a tap on a stop another device already skipped draws what's next", async ({ browser }) => {
    const { lesson, user } = await createStudySet();
    const [page, other] = await Promise.all([openAs(browser, user), openAs(browser, user)]);

    await finishFirstSet(page, lesson.id);
    await other.goto("/session");

    await expect(storyTitle(other, "Reading a ratio")).toBeVisible();

    await page.getByRole("button", { name: /^More options for/u }).click();
    await page.getByRole("menuitem", { name: /^Skip/u }).click();

    await expect(storyTitle(page, "Practice")).toBeVisible();

    await other.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(storyTitle(other, "Practice")).toBeVisible();

    await Promise.all([page.context().close(), other.context().close()]);
  });
});

test.describe("A lesson that isn't written yet", () => {
  test("is written only once the learner taps Start, and a reload follows the same run", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet({ written: false });
    const page = await openAs(browser, user);
    await page.goto("/session");

    const start = page.getByRole("button", { exact: true, name: "Start" });
    const writing = page.getByRole("list", { name: "Writing your lesson" });
    await expectHydrated(start);

    await expect(writing).toHaveCount(0);
    expect(await readRunId(lesson.id)).toBeNull();

    await start.click();

    await expect(writing).toBeVisible();

    await expect.poll(() => readRunId(lesson.id)).not.toBeNull();

    const runId = await readRunId(lesson.id);
    await page.reload();

    await expect(writing).toBeVisible();
    await expect(start).toHaveCount(0);
    expect(await readRunId(lesson.id)).toBe(runId);

    await page.context().close();
  });

  test("writes again from Try again when its writing failed", async ({ browser }) => {
    const { lesson, user } = await createStudySet({ written: false });
    await prisma.lesson.update({ data: { contentStatus: "failed" }, where: { id: lesson.id } });

    const page = await openAs(browser, user);
    await page.goto("/session");
    const retry = page.getByRole("button", { name: "Try again" });

    await expect(page.getByText("This lesson didn't finish writing.")).toBeVisible();

    await expectHydrated(retry);
    await retry.click();

    await expect(page.getByRole("list", { name: "Writing your lesson" })).toBeVisible();
    await expect(retry).toHaveCount(0);

    await expect.poll(() => readRunId(lesson.id)).not.toBeNull();

    await page.context().close();
  });

  test("shows its writing as it happens and is offered once written", async ({ browser }) => {
    const { lesson, user } = await createStudySet({ written: false });
    const runId = `e2e-set-lesson-${randomUUID()}`;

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

    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page.getByText(LESSON_QUESTION)).toBeVisible();

    await page.context().close();
  });
});
