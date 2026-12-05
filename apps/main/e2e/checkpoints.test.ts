import { expectHydrated } from "@zoonk/e2e/hydration";
import {
  CHECKPOINT_PASS_MARK,
  CHECKPOINT_QUESTIONS,
  answerDuelQuestion,
  checkDuelQuestion,
  createCheckpointLearner,
  playDuel,
} from "./checkpoint-fixtures";
import { expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import { openAs, pressThrough } from "./study-day";

const question = (number: number) => `Question ${number} of ${CHECKPOINT_QUESTIONS}`;

test.describe("A checkpoint from today's session", () => {
  test("continues back to the session by keyboard, to the day's summary", async ({ browser }) => {
    const { block, boss, user } = await createCheckpointLearner();
    const page = await openAs(browser, user);

    await page.goto("/today");

    await expectHydrated(page.getByRole("button", { name: /^Start/u }));
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/challenge/${boss.id}\\?session=`, "u"));

    await expectHydrated(page.getByRole("button", { exact: true, name: "Start" }));
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/checkpoint/${block.id}\\?session=`, "u"));

    await playDuel(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "You beat the Trickster!" }),
    ).toBeVisible();

    const enter = () => page.keyboard.press("Enter");

    // What the fight earned follows the showdown one screen at a time: the first win's glasses,
    // then the certificate of the course the plan's last challenge finished.
    await pressThrough(page, enter, page.getByRole("heading", { level: 1, name: "Star glasses!" }));

    await expect(page.getByRole("button", { name: /^Wear them/u })).toBeVisible();

    await pressThrough(
      page,
      enter,
      page.getByRole("heading", { level: 1, name: "Course complete!" }),
    );

    await expect(page.getByRole("link", { name: /^Continue/u })).toHaveAttribute(
      "href",
      "/session",
    );

    await pressThrough(
      page,
      enter,
      page.getByRole("heading", { level: 1, name: "Done for today" }),
    );

    // The summary's address may name its goal once it's read (`?goal=`), so only its path counts.
    await expect(page).toHaveURL((url) => url.pathname === "/session");

    // The day's end shows its screens one at a time, and the last one holds Finish.
    await pressThrough(page, enter, page.getByRole("link", { name: "Finish" }));

    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/today$/u);

    await page.context().close();
  });

  test("a challenge link that isn't the learner's says the page wasn't found", async ({
    browser,
  }) => {
    const { user } = await createCheckpointLearner();
    const page = await openAs(browser, user);

    await page.goto("/challenge/0f3a9c1e-5b7d-4e2a-9c61-7d8e4b2a1f30");

    await expect(page.getByRole("heading", { name: "This page isn't here" })).toBeVisible();

    await page.context().close();
  });

  test("Back from a duel just started continues it from the first question", async ({
    browser,
  }) => {
    const { block, boss, user } = await createCheckpointLearner();
    const page = await openAs(browser, user);
    const checkpointUrl = new RegExp(`/checkpoint/${block.id}$`, "u");

    await page.goto(`/challenge/${boss.id}`);
    await page.getByRole("button", { name: "Start" }).click();

    await expect(page).toHaveURL(checkpointUrl);
    await expect(page.getByRole("progressbar", { name: question(1) })).toBeAttached();

    // Start began the duel, so the intro, read again, picks it up even before an answer.
    await page.goBack();

    await expect(page).toHaveURL(new RegExp(`/challenge/${boss.id}$`, "u"));

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page).toHaveURL(checkpointUrl);
    await expect(page.getByRole("progressbar", { name: question(1) })).toBeAttached();

    await page.context().close();
  });

  test("opened again, it asks after the questions answered in another tab", async ({ browser }) => {
    const { block, boss, user } = await createCheckpointLearner();
    const page = await openAs(browser, user);
    const checkpointUrl = new RegExp(`/checkpoint/${block.id}$`, "u");

    await page.goto(`/challenge/${boss.id}`);
    await page.getByRole("button", { name: "Start" }).click();

    await expect(page.getByRole("progressbar", { name: question(1) })).toBeAttached();

    await page.goBack();

    const other = await page.context().newPage();
    await other.goto(`/checkpoint/${block.id}`);
    await answerDuelQuestion(other, 1);

    await expect(other.getByRole("progressbar", { name: question(2) })).toBeAttached();

    // The intro reads the duel under way again, so it picks it up instead of starting it.
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page).toHaveURL(checkpointUrl);
    await expect(page.getByRole("progressbar", { name: question(2) })).toBeAttached();

    await page.context().close();
  });

  test("keeps the last question on screen while its result loads", async ({ browser }) => {
    const { block, boss, user } = await createCheckpointLearner();
    const page = await openAs(browser, user);
    await page.goto(`/challenge/${boss.id}`);
    await page.getByRole("button", { name: "Start" }).click();

    for (let number = 1; number < CHECKPOINT_PASS_MARK; number += 1) {
      // oxlint-disable-next-line no-await-in-loop -- A duel is answered one question at a time.
      await answerDuelQuestion(page, number);
    }

    await checkDuelQuestion(page, CHECKPOINT_PASS_MARK);

    await holdActionAnswer(page, `/checkpoint/${block.id}`, {
      start: () => page.getByRole("button", { name: /^Continue/u }).click(),
      whileHeld: async () => {
        await expect(page.getByRole("status")).toHaveText(/^Hit!.*Shield broken$/u);
        await expect(page.getByRole("radio", { name: "Right answer" })).toBeVisible();

        await expect(
          page.getByRole("progressbar", { name: question(CHECKPOINT_PASS_MARK) }),
        ).toBeAttached();
      },
    });

    await expect(
      page.getByRole("heading", { level: 1, name: "You beat the Trickster!" }),
    ).toBeVisible();

    await page.context().close();
  });

  test("leaving while its challenge starts keeps the learner where they went", async ({
    browser,
  }) => {
    const { boss, user } = await createCheckpointLearner();
    const page = await openAs(browser, user);
    await page.goto(`/challenge/${boss.id}`);

    const followed = await holdActionAnswer(page, `/challenge/${boss.id}`, {
      away: /\/checkpoint\//u,
      start: () => page.getByRole("button", { name: "Start" }).click(),
      whileHeld: async () => {
        await page.getByRole("link", { name: "Leave" }).click();

        await expect(page).toHaveURL(/\/today$/u);
      },
    });

    expect(followed).toBe(false);
    await expect(page).toHaveURL(/\/today$/u);

    await page.context().close();
  });
});
