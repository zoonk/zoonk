import { type Browser, type Locator, type Page, expect } from "@playwright/test";
import { db, eq, tables } from "@zoonk/db";
import { type E2EUser } from "@zoonk/e2e/fixtures/users";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { pressAnswerKey } from "./answer-key";

export async function writeStudyLesson(lessonId: string) {
  await libraryStepFixture({
    content: playableStepContent.check,
    kind: "check",
    lessonId,
    position: 0,
  });

  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(eq(tables.lessons.id, lessonId));
}

type StoredMission = {
  anchor: Record<string, string>;
  detail?: Record<string, number | string>;
  firstStep?: boolean;
  kind: string;
  opens?: Record<string, string>;
  total: number;
};

export async function saveMissions(sessionId: string, picks: StoredMission[]) {
  await db
    .update(tables.studySessions)
    .set({ missions: { picks, version: 1 } })
    .where(eq(tables.studySessions.id, sessionId));
}

export async function openAs(browser: Browser, user: E2EUser): Promise<Page> {
  const context = await browser.newContext({ storageState: user.storageState });
  return context.newPage();
}

/**
 * A lesson's completion save goes out only once its start has returned, so a one-screen lesson
 * finished right after it opens waits for both. A learner reading the screen never does.
 */
export function waitForLessonStart(page: Page, lessonId: string) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/api/library/lessons/${lessonId}/starts`,
  );
}

const SCREEN_CHANGE_TIMEOUT_MS = 5000;

/**
 * A finished task's story shows one screen per press, each under its own title, so
 * this presses once per screen until `arrived` shows.
 */
export async function pressThrough(page: Page, press: () => Promise<void>, arrived: Locator) {
  const title = page.getByRole("heading", { level: 1 }).first();

  const hasMoved = async (before: string | null) => {
    if (await arrived.isVisible()) {
      return true;
    }

    const now = await title.textContent({ timeout: 1000 }).catch(() => null);
    return now !== null && now !== before;
  };

  await expect(async () => {
    if (await arrived.isVisible()) {
      return;
    }

    const before = await title.textContent();
    await press();
    await expect.poll(() => hasMoved(before), { timeout: SCREEN_CHANGE_TIMEOUT_MS }).toBe(true);
    await expect(arrived).toBeVisible({ timeout: 1 });
  }).toPass({ intervals: [0], timeout: 20_000 });
}

/**
 * A story screen's way on: Continue, or "Not now" where the week's screen asks about a reminder.
 * Clicked, since Enter would press Up next's Start once it stands in its place.
 */
export function storyOnward(page: Page): Locator {
  return page
    .getByRole("button", { exact: true, name: "Not now" })
    .or(page.getByRole("button", { name: /^Continue/u }));
}

/** A finished lesson of a plan counts the goal's; one outside it only says it's over. */
export function lessonDone(page: Page): Locator {
  return page.getByRole("heading", {
    level: 1,
    name: /^(?:Lesson complete|[\d,]+ lessons? done)$/u,
  });
}

export const LESSON_QUESTION = 'What does the electron "cloud" show?';

export function storyTitle(page: Page, title: string) {
  return page.getByRole("heading", { exact: true, level: 1, name: title });
}

export function goOnTo(page: Page, title: string) {
  return pressThrough(
    page,
    () => storyOnward(page).click({ timeout: 1000 }),
    storyTitle(page, title),
  );
}

export async function playStudyLesson(page: Page) {
  await expect(page.getByText(LESSON_QUESTION)).toBeVisible();
  const right = page.getByRole("radio", { name: "Where the electron is most likely to be found" });
  await pressAnswerKey(page, right);
  await expect(right).toBeChecked();

  await page.getByRole("button", { exact: true, name: "Check" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
  await page.getByRole("button", { name: /^(?:Continue|Finish)$/u }).click();

  await expect(lessonDone(page)).toBeVisible();
}
