import { type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { type Filter, db, eq, foundRow, matching, tables } from "../../../packages/db/src/index";
import { HEAVY, TURNING, giveCourse, moveAnswersBack, openShop } from "./_test-utils/shop";

test.use({ viewport: { height: 844, width: 390 } });

async function openQuestion(page: Page, company: string): Promise<void> {
  await page.goto(`/c/${company}`);
  await page.getByRole("link", { name: "Start" }).click();
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText(HEAVY.question)).toBeVisible();
}

async function answer(page: Page, option: string): Promise<void> {
  await page.getByRole("radio", { name: option }).click();
  await page.getByRole("button", { name: "Check" }).click();
}

async function finishLesson(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
}

/** From the first one's question, answered, to the end of the second. */
async function finishBothLessons(page: Page): Promise<void> {
  await finishLesson(page);
  await page.getByRole("link", { name: "Next lesson" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await answer(page, TURNING.right);
  await finishLesson(page);
}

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

async function openWithCourse({
  baseURL,
  lead,
  page,
  phone,
}: {
  baseURL: string | undefined;
  lead: BrowserContext;
  page: Page;
  phone: BrowserContext;
}) {
  const shop = await openShop({ baseURL, lead, worker: phone });
  await giveCourse(page, shop);
  return shop;
}

test("somebody takes what their lead gave them, leaves in the middle and finishes, and their lead sees only that", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({
    timezoneId: "America/Los_Angeles",
    viewport: { height: 844, width: 390 },
  });

  const { company, worker } = await openWithCourse({ baseURL, lead: context, page, phone });

  const lesson = await phone.newPage();
  await lesson.clock.install();
  await openQuestion(lesson, company);
  await answer(lesson, HEAVY.right);

  await expect(lesson.getByText(HEAVY.reason)).toBeVisible();

  await leaveTab(lesson, "06:00");

  await expect(lesson.getByText(HEAVY.reason)).toBeVisible();
  await expect(lesson.getByRole("radio", { name: HEAVY.right })).toBeChecked();

  await finishBothLessons(lesson);

  await expect(lesson.getByRole("heading", { name: "You finished Safe lifting" })).toBeVisible();

  await page.goto(`/c/${company}/team`);
  await page.getByRole("link", { name: worker }).click();

  await expect(page.getByRole("heading", { level: 1, name: worker })).toBeVisible();

  await expect(
    page.getByRole("listitem").filter({ hasText: "Safe lifting" }).getByText("Done"),
  ).toBeAttached();

  // How they answered is theirs.
  await expect(page.getByText(HEAVY.question)).toHaveCount(0);

  // Their company is in another time zone, and what we write to them arrives by their own clock.
  await expect
    .poll(() =>
      db.query.teamsPeople.findFirst({
        columns: { timeZone: true },
        where: { company: { address: company }, name: worker },
      }),
    )
    .toStrictEqual({ timeZone: "America/Los_Angeles" });
});

test("what a company wrote for its people is a step of the course, and the proof has it", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const shop = await openShop({ baseURL, lead: context, worker: phone });
  const words = `The ramp is wet when it rains. Take door ${uniqueTag()}.`;

  await db
    .update(tables.teamsTrainings)
    .set({ companyFacts: { words: { risks: words } } })
    .where(eq(tables.teamsTrainings.id, shop.trainingId));

  await giveCourse(page, shop);

  const lesson = await phone.newPage();
  await openQuestion(lesson, shop.company);
  await answer(lesson, HEAVY.right);
  await finishBothLessons(lesson);

  await expect(lesson.getByText("From your company")).toBeVisible();

  await lesson.getByRole("link", { name: "Go on" }).click();

  await expect(lesson.getByText(words)).toBeVisible();

  await lesson.getByRole("button", { name: "Go on" }).click();

  await expect(lesson.getByRole("heading", { name: "All done" })).toBeVisible();

  const { textHashes } = foundRow(
    await db.query.teamsProofs.findFirst({ where: { trainingId: shop.trainingId } }),
  );

  await expect(
    db.query.teamsTexts.findMany({
      columns: { words: true },
      where: { hash: { in: textHashes }, words },
    }),
  ).resolves.toHaveLength(1);
});

test("an answer given with no connection is there when it comes back, and the lesson ends", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const { company, group, trainingId } = await openShop({ baseURL, lead: context, worker: phone });

  await giveCourse(page, { company, group, trainingId });

  const lesson = await phone.newPage();
  await openQuestion(lesson, company);
  await phone.setOffline(true);
  await answer(lesson, HEAVY.right);
  await phone.setOffline(false);

  await expect(lesson.getByText(HEAVY.reason)).toBeVisible();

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

  const { company, worker } = await openWithCourse({ baseURL, lead: context, page, phone });

  const lesson = await phone.newPage();
  await openQuestion(lesson, company);
  await answer(lesson, HEAVY.wrong);

  await expect.poll(() => moveAnswersBack(worker)).toBe(1);

  await lesson.clock.install();
  await lesson.goto(`/c/${company}/again`);
  await Promise.all([lesson.waitForResponse("**/api/lesson/returns"), answer(lesson, HEAVY.right)]);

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

test("a law's course comes back as often as its law asks, also given from the course's own page", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const shop = await openShop({ baseURL, lead: context, worker: await browser.newContext() });
  const where = { id: shop.trainingId } satisfies Filter<"teamsTrainings">;

  await db
    .update(tables.teamsTrainings)
    .set({ cardId: "us-shop-violence-new-york", lawSchedule: "large" })
    .where(matching.teamsTrainings(where));

  await giveCourse(page, shop);

  await expect(
    db.query.teamsAssignments.findMany({ where: { trainingId: shop.trainingId } }),
  ).resolves.toMatchObject([{ everyMonths: 12 }]);
});
