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
import { openAs, pressUntil } from "./study-day";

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

    // The duel ends on the Trickster's own screen, and what the day earned comes after it.
    const won = page.getByRole("heading", { level: 1, name: "You beat the Trickster!" });
    await expect(won).toBeVisible();

    // The plan's last challenge finishes the course: its certificate plays before the glasses.
    const certificate = page.getByRole("dialog", { name: "Course complete!" });
    await pressUntil(() => page.keyboard.press("Enter"), certificate);
    await expect(certificate.getByRole("button", { name: /^Continue/u })).toBeFocused();
    await pressUntil(() => page.keyboard.press("Enter"), certificate, { visible: false });

    const ceremony = page.getByRole("dialog", { name: "Star glasses!" });
    await expect(ceremony.getByRole("button", { name: "Wear them" })).toBeFocused();
    await pressUntil(() => page.keyboard.press("Enter"), ceremony, { visible: false });

    await expect(won).toBeFocused();

    await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/session");

    await pressUntil(
      () => page.keyboard.press("Enter"),
      page.getByRole("heading", { level: 1, name: /^Done in /u }),
    );

    // The summary's address may name its goal once it's read (`?goal=`), so only its path counts.
    await expect(page).toHaveURL((url) => url.pathname === "/session");
    await expect(ceremony).toBeHidden();
    // The summary's Finish waits out an Enter meant for the screen before it.
    const finish = page.getByRole("link", { name: "Finish" });
    await pressUntil(() => page.keyboard.press("Enter"), finish, { visible: false });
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

  test("Back from the checkpoint its challenge opened finds the challenge ready to start", async ({
    browser,
  }) => {
    const { block, boss, user } = await createCheckpointLearner();
    const page = await openAs(browser, user);
    const checkpointUrl = new RegExp(`/checkpoint/${block.id}$`, "u");

    await page.goto(`/challenge/${boss.id}`);
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page).toHaveURL(checkpointUrl);
    await expect(page.getByRole("progressbar", { name: question(1) })).toBeAttached();

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/challenge/${boss.id}$`, "u"));
    await page.getByRole("button", { name: "Start" }).click();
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

    await page.getByRole("button", { name: "Start" }).click();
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
