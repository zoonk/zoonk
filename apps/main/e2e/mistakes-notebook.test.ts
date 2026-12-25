import { db, eq, matching, tables } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { type Page, expect, test } from "./fixtures";
import { createMistakeLearner } from "./mistake-drill-days";
import { openAs, pressThrough, storyOnward } from "./study-flow";

function tally(page: Page, text: string) {
  return page.locator('[data-slot="mistakes-tally"]').getByText(text, { exact: true });
}

test.describe("Mistakes notebook", () => {
  test("replays a lesson's original after a lost response and leaves another mistake on its skill open", async ({
    browser,
  }) => {
    const { user, drills } = await createMistakeLearner({ causes: ["misread"] });
    const drill = drills[0]!;

    const step = await libraryStepFixture({
      content: playableStepContent.check,
      kind: "check",
      lessonId: drill.lesson.id,
      skillId: drill.skill.id,
    });

    const other = await mistakeFixture({
      cause: "guess",
      createdAt: new Date(drill.mistake.createdAt.getTime() + 1),
      itemId: drill.original.id,
      skillId: drill.skill.id,
      snapshot: { answer: "Wrong answer", question: "misread first question?" },
      userId: user.id,
    });

    await db
      .update(tables.mistakes)
      .set({
        itemId: null,
        snapshot: {
          answer: "The electron's exact path",
          question: playableStepContent.check.question,
        },
        stepId: step.id,
      })
      .where(eq(tables.mistakes.id, drill.mistake.id));

    const page = await openAs(browser, user);
    await page.goto("/mistakes");
    await page.getByRole("link", { name: /^Practice \d+ mistakes?/u }).click();

    await expect(
      page.getByRole("heading", { name: playableStepContent.check.question }),
    ).toBeVisible();

    await page
      .getByRole("radio", { name: "Where the electron is most likely to be found" })
      .click();

    await page.route(
      `**/api/me/mistakes/${drill.mistake.id}/answers`,
      async (route) => {
        await route.fetch();
        await route.abort("failed");
      },
      { times: 1 },
    );

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect(page.getByRole("alert").filter({ hasText: "Not saved yet" })).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect(
      page.getByRole("region", { name: "Answer feedback" }).getByText("Correct!"),
    ).toBeVisible();

    await expect
      .poll(() =>
        db.$count(tables.attempts, matching.attempts({ stepId: step.id, userId: user.id })),
      )
      .toBe(1);

    await expect
      .poll(() =>
        db.query.mistakes.findFirst({ columns: { status: true }, where: { id: other.id } }),
      )
      .toStrictEqual({ status: "open" });

    const leave = page.getByRole("link", { exact: true, name: "Leave" });

    await expect(leave).toHaveAccessibleDescription("What you answered counts.");

    await leave.click();
    await page.getByRole("link", { name: "Continue practice" }).click();

    await expect(page.getByRole("progressbar", { name: "Question 2 of 2" })).toBeVisible();

    await page.getByRole("button", { name: "I’m not sure" }).click();

    await expect(page.getByRole("region", { name: "Answer feedback" })).toContainText(
      "Here’s a good answer",
    );

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();

    await expect(page.getByText("1 mistake fixed", { exact: true })).toBeVisible();

    const done = page.getByRole("link", { name: "Done" });
    await pressThrough(page, () => storyOnward(page).click({ timeout: 1000 }), done);
    await done.click();

    await expect(tally(page, "1 fixed")).toBeVisible();
    await expect(tally(page, "1 to fix")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Practice \d+ mistakes?/u })).toBeVisible();

    await page.context().close();
  });
});
