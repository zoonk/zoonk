import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { isJsonObject } from "@zoonk/utils/json";
import { type Page, expect, test } from "./fixtures";
import { type StreamEvent, followRun } from "./generation-run";
import { confirmLessonWriter } from "./lesson-writer";
import {
  LESSON_QUESTION,
  goOnTo,
  openAs,
  playStudyLesson,
  storyTitle,
  waitForLessonStart,
  writeStudyLesson,
} from "./study-flow";
import { createStudySet, findTodayStart, seedPracticeStop } from "./study-set";

function stageHeading(page: Page, lessonsDone: number) {
  return page.getByRole("heading", { name: `Stage 1, ${lessonsDone} of 9 lessons` });
}

test.describe("A block of lessons", () => {
  test("starts and resumes a lesson from Today, then its practice closes the block and opens the next one", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet();
    const page = await openAs(browser, user);
    const prefetched = waitForFullPrefetch(page, `/learn/${lesson.id}`);
    await page.goto("/today");

    await expect(stageHeading(page, 0)).toBeVisible();

    // React marks the link before the screen's Enter shortcut is listening.
    await prefetched;
    const started = waitForLessonStart(page, lesson.id);
    await page.keyboard.press("Enter");

    await expect(page.getByText(LESSON_QUESTION)).toBeVisible();

    const response = await started;

    expect(response.ok()).toBe(true);

    await page.getByRole("link", { name: "Leave" }).click();

    await expect(findTodayStart(page)).toHaveAccessibleName("Continue");

    await findTodayStart(page).click();
    await playStudyLesson(page);

    await goOnTo(page, "Finding the new price");

    await expect(storyTitle(page, "Finding the new price")).toBeFocused();

    await page.getByRole("link", { name: "Leave" }).click();

    await expect(stageHeading(page, 1)).toBeVisible();

    await findTodayStart(page).click();
    await playStudyLesson(page);
    await goOnTo(page, "Comparing discounts");

    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await playStudyLesson(page);
    await goOnTo(page, "Percentages");
    const practice = page.getByRole("button", { name: "More options for Practice" });

    await expect(practice).toBeVisible();

    await page.reload();
    await practice.click();
    await page.getByRole("menuitem", { name: "Skip this practice" }).click();

    await expect(storyTitle(page, "Percentages")).toBeVisible();
    await expect(page.getByRole("img", { name: "3 of 3 done" })).toBeVisible();

    await goOnTo(page, "Reading a ratio");
    await page.getByRole("link", { name: "Leave" }).click();

    await expect(stageHeading(page, 3)).toBeVisible();
    await expect(page.getByRole("region", { name: "Ratios" })).toBeVisible();
    await expect(page.getByRole("link", { exact: true, name: "Reading a ratio" })).toBeVisible();
  });

  test("a reload keeps an answered practice waiting for Finish", async ({ browser }) => {
    const { goal, user } = await createStudySet();
    await seedPracticeStop(goal.id);
    const page = await openAs(browser, user);
    await page.goto("/session");

    await expect(storyTitle(page, "Ratios")).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await page.waitForURL((url) => url.searchParams.has("block"));

    const blockWhere = {
      kind: "practice",
      session: { goalId: goal.id },
    } satisfies Filter<"studySessionBlocks">;

    await expect
      .poll(() => db.$count(tables.studySessionBlocks, matching.studySessionBlocks(blockWhere)))
      .toBe(1);

    const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: blockWhere }));
    const rawIds = isJsonObject(block.payload) ? block.payload.itemIds : null;
    const itemIds = Array.isArray(rawIds) ? rawIds.filter((id) => typeof id === "string") : [];

    expect(itemIds.length).toBeGreaterThan(0);

    const answers = await Promise.all(
      itemIds.map(async (itemId) => {
        const attempt = await attemptFixture({
          itemId,
          studySessionId: block.sessionId,
          userId: user.id,
        });

        return { attemptId: attempt.id, itemId };
      }),
    );

    // A block's closing practice counts only the answers it recorded.
    await db
      .update(tables.studySessionBlocks)
      .set({
        payload: {
          ...(isJsonObject(block.payload) ? block.payload : {}),
          checkpointAnswers: answers,
        },
      })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await page.reload();
    const finish = page.getByRole("button", { exact: true, name: "Finish" });

    await expect(finish).toBeVisible();

    const readStatus = async () => {
      const saved = foundRow(
        await db.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
      );

      return saved.status;
    };

    expect(await readStatus()).toBe("active");

    await finish.click();

    await expect.poll(readStatus).toBe("completed");
    await expect(storyTitle(page, "Practice complete")).toBeVisible();

    await goOnTo(page, "Ratios");
    await goOnTo(page, "Finding the average");
  });

  test("Undo brings a skipped lesson back to the path", async ({ browser }) => {
    const { goal, lesson, user } = await createStudySet();
    const page = await openAs(browser, user);
    await page.goto("/session");

    await page.getByRole("button", { name: `More options for ${lesson.title}` }).click();
    await page.getByRole("menuitem", { name: "Skip this lesson" }).click();

    await expect(storyTitle(page, "Finding the new price")).toBeVisible();

    const status = () =>
      db.query.planItems
        .findFirst({ where: { lessonId: lesson.id, plan: { goalId: goal.id } } })
        .then(foundRow)
        .then((item) => item.status);

    await expect.poll(status).toBe("skipped");

    await page.getByRole("button", { exact: true, name: "Undo" }).click();

    await expect.poll(status).toBe("todo");

    await page.goto("/today");

    await expect(stageHeading(page, 0)).toBeVisible();
    await expect(page.getByRole("link", { name: lesson.title })).toBeVisible();

    await page.context().close();
  });

  test("Add back on the Plan returns a skipped lesson to its stage at once", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet();
    const page = await openAs(browser, user);
    await page.goto("/session");

    await page.getByRole("button", { name: `More options for ${lesson.title}` }).click();
    await page.getByRole("menuitem", { name: "Skip this lesson" }).click();

    await expect(storyTitle(page, "Finding the new price")).toBeVisible();

    await page.goto("/plan");
    const skipped = page.getByRole("region", { name: "Skipped" });
    await skipped.getByRole("button", { name: /Skipped/u }).click();
    await skipped.getByRole("button", { name: "Add back" }).click();

    await expect(skipped).toHaveCount(0);

    await expect(
      page.getByRole("link", { name: /Percentages 0 of 3 lessons done/u }),
    ).toBeVisible();
  });

  test("a tap on a lesson another device already skipped opens the lesson that was tapped", async ({
    browser,
  }) => {
    const { user } = await createStudySet();
    const [page, other] = await Promise.all([openAs(browser, user), openAs(browser, user)]);
    await Promise.all([page.goto("/session"), other.goto("/session")]);

    await expect(storyTitle(other, "Discounts in your head")).toBeVisible();

    await page.getByRole("button", { name: "More options for Discounts in your head" }).click();
    await page.getByRole("menuitem", { name: "Skip this lesson" }).click();

    await expect(storyTitle(page, "Finding the new price")).toBeVisible();

    await other.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(other.getByRole("main", { name: "Lesson content" })).toBeVisible();
    await expect(storyTitle(other, "Discounts in your head")).toBeVisible();
  });
});

async function readRunId(lessonId: string) {
  const { contentRunId } = foundRow(await db.query.lessons.findFirst({ where: { id: lessonId } }));
  return contentRunId;
}

test.describe("A lesson that isn't written yet", () => {
  test("is written only once the learner taps Start, and a reload follows the same run", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet({ written: false });
    const page = await openAs(browser, user);
    await page.goto("/session");

    const start = page.getByRole("button", { exact: true, name: "Start" });
    const writing = page.getByRole("progressbar", { name: "Writing your lesson" });
    await expectHydrated(start);

    await expect(writing).toHaveCount(0);
    expect(await readRunId(lesson.id)).toBeNull();

    await start.click();

    await expect(writing).toBeVisible();

    await expect.poll(() => readRunId(lesson.id)).not.toBeNull();

    const runId = await readRunId(lesson.id);
    await page.reload();

    await expect(writing).toBeVisible();
    await expect(start).toBeDisabled();
    expect(await readRunId(lesson.id)).toBe(runId);

    await page.context().close();
  });

  test("keeps Try again when a writer stops and follows the new run on retry", async ({
    browser,
  }) => {
    const { lesson, user } = await createStudySet({ written: false });
    const runId = `e2e-set-lesson-${randomUUID()}`;

    await db
      .update(tables.lessons)
      .set({ contentRunId: runId, contentStatus: "running" })
      .where(eq(tables.lessons.id, lesson.id));

    const page = await openAs(browser, user);
    const readiness = `**/v1/library/lessons/${lesson.id}/readiness`;

    await page.route(`**/v1/generations/${runId}/events**`, () => {
      // Closing the stream would interrupt the first readiness check and start another one.
    });

    await page.route(readiness, (route) => route.abort());

    await page.route(
      readiness,
      async (route) => {
        await db
          .update(tables.lessons)
          .set({ contentStatus: "failed" })
          .where(eq(tables.lessons.id, lesson.id));

        await route.continue();
      },
      { times: 1 },
    );

    await Promise.all([
      page.waitForEvent("requestfailed", (request) =>
        request.url().endsWith(`/lessons/${lesson.id}/readiness`),
      ),
      page.goto(`/session?stop=lesson:${lesson.id}&generation=${runId}`),
    ]);

    const retry = page.getByRole("button", { name: "Try again" });

    await expect(
      page.getByRole("status").filter({ hasText: "We couldn’t get this lesson ready" }),
    ).toBeVisible();

    await expectHydrated(retry);
    await page.unroute(readiness);
    await retry.click();

    await expect(page.getByRole("progressbar", { name: "Writing your lesson" })).toBeVisible();
    await expect(retry).toHaveCount(0);

    await expect.poll(() => readRunId(lesson.id)).not.toBe(runId);
    expect(await readRunId(lesson.id)).not.toBeNull();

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

    await db
      .update(tables.lessons)
      .set({ contentRunId: runId, contentStatus: "running" })
      .where(eq(tables.lessons.id, lesson.id));

    const page = await openAs(browser, user);
    await followRun({ events, page, runId });
    await confirmLessonWriter({ lessonId: lesson.id, page, runId });
    await page.goto("/session");

    await expect(page.getByRole("progressbar", { name: "Writing your lesson" })).toBeVisible();

    await expect(page.getByRole("status").filter({ hasText: "Writing the lesson" })).toBeAttached();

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
