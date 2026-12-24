import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { answerForMockHeading, createAnytimeMockLearner } from "./anytime-mock-fixtures";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";

type Answers = Awaited<ReturnType<typeof createAnytimeMockLearner>>["answers"];

async function answerShown(page: Page, answers: Answers) {
  const main = page.getByRole("main");
  const heading = (await main.getByRole("heading", { level: 2 }).textContent()) ?? "";
  const right = answerForMockHeading({ answers, heading }).right;

  await page.getByRole("radio", { name: right }).click();

  await expect(page.getByRole("radio", { checked: true, name: right })).toBeVisible();

  return right;
}

async function countStoredAnswers(userId: string) {
  const rows = await prisma.orm.public.MockExamAnswer.where((row) =>
    row.mockExam.some((mockExam) => mockExam.userId.eq(userId)),
  ).all();

  return rows.filter((row) => row.answer !== null).length;
}

test.describe("Mock answers on a bad connection", () => {
  test("an answer that didn't get through is sent again, and every later one is saved", async ({
    browser,
  }) => {
    const { answers, user } = await createAnytimeMockLearner({ plus: true });
    const page = await openAs(browser, user);
    await page.clock.install();

    await page.goto("/mock/new");
    const subjects = page.getByRole("radiogroup", { name: "One subject" });
    await subjects.getByRole("radio", { name: /^Mathematics/u }).click();

    await expect(subjects.getByRole("radio", { name: /^Mathematics/u })).toBeChecked();

    await page.getByRole("button", { name: /^Start/u }).click();

    await expect(page.getByRole("timer", { name: "Time left" })).toBeVisible();

    await page.clock.pauseAt(new Date(Date.now() + 1000));

    let dropped = false;

    await page.route("**/*", async (route) => {
      const request = route.request();
      const isAction = request.method() === "POST" && request.headers()["next-action"];
      const isAnswer = (request.postData() ?? "").includes('"itemId"');

      if (!dropped && isAction && isAnswer) {
        dropped = true;
        await route.abort();
        return;
      }

      await route.fallback();
    });

    await answerShown(page, answers);

    const retrying = page.getByRole("status").filter({ hasText: "Your answer isn’t saved yet" });

    await expect(retrying).toBeVisible();
    await expect(retrying.getByRole("button", { name: "Try again" })).toBeEnabled();

    await page.clock.fastForward(1000);

    await expect.poll(() => countStoredAnswers(user.id)).toBe(1);
    await expect(retrying).toBeHidden();

    await page.getByRole("button", { name: /^Next/u }).click();
    await answerShown(page, answers);

    await expect.poll(() => countStoredAnswers(user.id)).toBe(2);

    await page.context().close();
  });

  test("closing a mock while offline keeps the unsaved answer and saves it when reopened", async ({
    browser,
  }) => {
    const { answers, user } = await createAnytimeMockLearner({ plus: true });
    const page = await openAs(browser, user);
    await page.clock.install();

    await page.goto("/mock/new");
    const subjects = page.getByRole("radiogroup", { name: "One subject" });
    await subjects.getByRole("radio", { name: /^Mathematics/u }).click();

    await expect(subjects.getByRole("radio", { name: /^Mathematics/u })).toBeChecked();

    await page.getByRole("button", { name: /^Start/u }).click();

    await expect(page.getByRole("timer", { name: "Time left" })).toBeVisible();

    await page.clock.pauseAt(new Date(Date.now() + 1000));

    const mockUrl = page.url();
    const blockId = new URL(mockUrl).pathname.split("/").at(-1);
    const replay = Promise.withResolvers<null>();
    let offline = true;

    await page.route("**/*", async (route) => {
      const request = route.request();
      const isAction = request.method() === "POST" && request.headers()["next-action"];
      const isAnswer = (request.postData() ?? "").includes('"itemId"');

      if (offline && isAction && isAnswer) {
        await route.abort();
        return;
      }

      if (isAction && isAnswer) {
        await replay.promise;
      }

      await route.fallback();
    });

    const right = await answerShown(page, answers);

    const retrying = page.getByRole("status").filter({ hasText: "Your answer isn’t saved yet" });

    await expect(retrying).toBeVisible();
    expect(await countStoredAnswers(user.id)).toBe(0);

    await page.getByRole("link", { name: "Leave" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Leave" }).click();
    await page.clock.fastForward(5000);

    await expect(page).toHaveURL(/\/today/u);
    expect(await countStoredAnswers(user.id)).toBe(0);

    offline = false;
    await page.clock.resume();
    await page.goto(mockUrl);

    await expect(page.getByRole("radio", { checked: true, name: right })).toBeVisible();

    const progress = page.getByRole("progressbar", { name: "Questions answered in this section" });

    await expect(progress).toHaveAttribute("aria-valuenow", "0");

    replay.resolve(null);

    await expect.poll(() => countStoredAnswers(user.id)).toBe(1);
    await expect(progress).not.toHaveAttribute("aria-valuenow", "0");

    await expect
      .poll(() =>
        page.evaluate(
          (prefix) =>
            Object.keys(globalThis.localStorage).filter((key) => key.startsWith(prefix)).length,
          `mock:${blockId}:`,
        ),
      )
      .toBe(0);

    await page.context().close();
  });
});
