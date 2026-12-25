import { db, eq, tables } from "@zoonk/db";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { expect, test } from "./fixtures";

const GOAL = "play the piano";
/** Longer than the lesson's set lasts when the app plays it. */
const SET_MS = 60_000;

test.describe("Learning an instrument", () => {
  test("a typed instrument opens lesson 1, and its first set finishes and is kept with no microphone", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    await goalUnderstandingFixture({
      goal: GOAL,
      result: { instrument: "piano", route: "instrument" },
      userId: noProgressUser.id,
    });

    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("Refused", "NotAllowedError"));
    });

    const next = page.getByRole("button", { exact: true, name: "Continue" });

    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(GOAL);
    await next.click();

    await expect(page.getByRole("heading", { name: "Choose your buddy" })).toBeVisible();

    await next.click();

    await expect(page.getByRole("heading", { name: "Piano" })).toBeVisible();

    await page.getByRole("button", { name: "Play lesson 1" }).click();
    await page.waitForURL(/\/learn\//u);

    const start = page.getByRole("button", { exact: true, name: "Start" });

    await expect(async () => {
      await next.click({ timeout: 1000 });

      await expect(start).toBeVisible({ timeout: 1000 });
    }).toPass();

    await page.clock.install();
    await start.click();

    await expect(page.getByText("Microphone is off")).toBeVisible();

    await page.clock.runFor(SET_MS);

    await expect(page.getByRole("heading", { name: "You played along" })).toBeVisible();

    await next.click();

    await expect(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    await expect(
      db.query.attempts.findMany({
        columns: { answer: true },
        where: { userId: noProgressUser.id },
      }),
    ).resolves.toMatchObject([
      { answer: { kind: "played", listened: false } },
      { answer: { kind: "played", listened: false } },
    ]);

    await expect(
      db.$count(tables.learnerSkills, eq(tables.learnerSkills.userId, noProgressUser.id)),
    ).resolves.toBeGreaterThan(0);
  });
});
