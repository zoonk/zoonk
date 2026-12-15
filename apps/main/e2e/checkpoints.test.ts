import { prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import {
  CHECKPOINT_QUESTIONS,
  answerDuelQuestion,
  createCheckpointLearner,
  playDuel,
} from "./checkpoint-fixtures";
import { expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import { openAs, pressThrough } from "./study-flow";
import { findTodayStart } from "./study-set";

const question = (number: number) => `Question ${number} of ${CHECKPOINT_QUESTIONS}`;

test.describe("A phase's challenge", () => {
  test("Today starts the phase's challenge, and the last challenge's story ends on Today", async ({
    browser,
  }) => {
    const { block, boss, goal, user } = await createCheckpointLearner();

    await prisma.goalSet.create({
      data: {
        goalId: goal.id,
        number: 2,
        phase: boss.phase,
        stops: {
          create: {
            blockId: block.id,
            key: `boss:${boss.phase}`,
            kind: "phaseEvent",
            planItemId: boss.id,
            position: 0,
            titleSnapshot: boss.titleSnapshot,
          },
        },
      },
    });

    const page = await openAs(browser, user);
    await page.goto("/today");

    const start = findTodayStart(page);
    await expectHydrated(start);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL((url) => url.pathname === `/checkpoint/${block.id}`);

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

    await pressThrough(page, enter, page.getByText("You finished your plan.", { exact: true }));

    await expect(page).toHaveURL(/\/today$/u);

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
