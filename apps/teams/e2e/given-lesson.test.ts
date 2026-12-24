import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { FINCH, joinFinch, moveAnswersBack } from "./_test-utils/finch-team";

test.use({ viewport: { height: 844, width: 390 } });

const QUESTION = /70-pound sofa/u;
const RIGHT = "Ask Elena for a second person";
const WRONG = "Take it alone, it’s only to the van";

async function giveCourse(
  page: Page,
  { group, trainingId }: { group: string; trainingId: string },
): Promise<void> {
  await page.goto(`/c/${FINCH}/courses/${trainingId}`);
  await page.getByRole("button", { name: "Give" }).click();
  await page.getByRole("checkbox", { name: group }).check({ force: true });
  await page.getByRole("button", { name: /^Give it to/u }).click();

  await expect(page.getByText("2 people have it")).toBeVisible();
}

/** The course's first lesson, up to its question. */
async function openQuestion(page: Page): Promise<void> {
  await page.goto(`/c/${FINCH}`);
  await page.getByRole("link", { name: "Start" }).click();
  // What the company sees of them, once, before the first course.
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText(QUESTION)).toBeVisible();
}

async function answer(page: Page, option: string): Promise<void> {
  await page.getByRole("radio", { name: option }).click();
  await page.getByRole("button", { name: "Check" }).click();
}

/** Every screen left, answering right, to the lesson's end. */
async function finishLesson(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
}

/** The tab goes to the back for that long, as when somebody serves a customer. */
async function leaveTab(page: Page, time: string): Promise<void> {
  const show = (state: "hidden" | "visible") =>
    page.evaluate((visibility) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => visibility,
      });

      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    }, state);

  await show("hidden");
  await page.clock.fastForward(time);
  await show("visible");
}

test("somebody takes what their lead gave them, leaves in the middle and finishes, and their lead sees only that", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });

  const { group, trainingId, worker } = await joinFinch({ baseURL, lead: context, worker: phone });

  await giveCourse(page, { group, trainingId });

  const lesson = await phone.newPage();
  await lesson.clock.install();
  await openQuestion(lesson);
  await answer(lesson, RIGHT);

  await expect(lesson.getByText("Weight decides, not distance.")).toBeVisible();

  await leaveTab(lesson, "06:00");

  // The player's key keeps this, whether or not the page is read again.
  await expect(lesson.getByText("Weight decides, not distance.")).toBeVisible();
  await expect(lesson.getByRole("radio", { name: RIGHT })).toBeChecked();

  await finishLesson(lesson);
  await lesson.getByRole("link", { name: "Next lesson" }).click();
  await lesson.getByRole("button", { name: "Continue" }).click();
  await answer(lesson, "Feet first, then your body");
  await finishLesson(lesson);

  await expect(lesson.getByRole("heading", { name: "You finished Safe lifting" })).toBeVisible();

  await page.goto(`/c/${FINCH}/team`);
  await page.getByRole("link", { name: worker }).click();

  await expect(page.getByText(/^finished/u)).toBeVisible();
  await expect(page.getByRole("img", { name: "Done" })).toBeVisible();
  // How they answered is theirs.
  await expect(page.getByText(QUESTION)).toHaveCount(0);
});

test("an answer given with no connection is there when it comes back, and the lesson ends", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const { group, trainingId } = await joinFinch({ baseURL, lead: context, worker: phone });

  await giveCourse(page, { group, trainingId });

  const lesson = await phone.newPage();
  await openQuestion(lesson);
  await phone.setOffline(true);
  await answer(lesson, RIGHT);
  await phone.setOffline(false);

  await expect(lesson.getByText("Weight decides, not distance.")).toBeVisible();

  await finishLesson(lesson);

  await expect(lesson.getByRole("link", { name: "Next lesson" })).toBeVisible();
});

test("a question somebody missed comes back another day, and stays while they read why", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const { group, trainingId, worker } = await joinFinch({ baseURL, lead: context, worker: phone });

  await giveCourse(page, { group, trainingId });

  const lesson = await phone.newPage();
  await openQuestion(lesson);
  await answer(lesson, WRONG);

  await expect.poll(() => moveAnswersBack(worker)).toBe(1);

  await lesson.clock.install();
  await lesson.goto(`/c/${FINCH}/again`);
  await Promise.all([lesson.waitForResponse("**/api/lesson/returns"), answer(lesson, RIGHT)]);

  const readAgain: string[] = [];

  lesson.on("request", (request) => {
    if (request.headers().rsc && request.url().includes("/again")) {
      readAgain.push(request.url());
    }
  });

  await leaveTab(lesson, "06:00");
  await lesson.getByRole("button", { name: "Continue" }).click();

  await expect(lesson.getByRole("heading", { name: "That’s all of them" })).toBeVisible();
  // Nothing is left to answer, so reading the page again sends them away from what they're reading.
  expect(readAgain).toStrictEqual([]);
});
