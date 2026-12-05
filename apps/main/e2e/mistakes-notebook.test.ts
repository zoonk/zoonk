import { prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { type Page, expect, test } from "./fixtures";
import { createMistakeLearner } from "./mistake-drill-days";
import { openAs } from "./study-day";

function endEdge(element: Element) {
  return element.getBoundingClientRect().right;
}

/** The readout over the tabs, such as "2 to fix" or "1 fixed". */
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
      createdAt: new Date(drill.mistake.createdAt.getTime() + 1),
      itemId: drill.original.id,
      skillId: drill.skill.id,
      snapshot: { answer: "Wrong answer", question: "misread first question?" },
      userId: user.id,
    });

    await prisma.mistake.update({
      data: {
        itemId: null,
        snapshot: {
          answer: "The electron's exact path",
          question: playableStepContent.check.question,
        },
        stepId: step.id,
      },
      where: { id: drill.mistake.id },
    });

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

    await expect(
      page.getByRole("alert").filter({ hasText: "Your answers are kept" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect(
      page.getByRole("region", { name: "Answer feedback" }).getByText("Correct!"),
    ).toBeVisible();

    await expect
      .poll(() => prisma.attempt.count({ where: { stepId: step.id, userId: user.id } }))
      .toBe(1);

    await expect
      .poll(() => prisma.mistake.findUnique({ select: { status: true }, where: { id: other.id } }))
      .toStrictEqual({ status: "open" });

    await page.getByRole("button", { name: "Leave. What you answered counts." }).click();

    await expect(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();

    await page.getByRole("link", { name: "Done" }).click();

    await expect(tally(page, "1 fixed")).toBeVisible();
    await expect(tally(page, "1 to fix")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Practice \d+ mistakes?/u })).toBeVisible();

    await page.context().close();
  });

  test("practice counts toward today, stopped early too, the notebook shows it on the way back, and the next run takes the rest", async ({
    browser,
  }) => {
    const { user } = await createMistakeLearner({ causes: ["trap", "guess"] });
    const page = await openAs(browser, user);

    await page.goto("/mistakes");

    await expect(tally(page, "2 to fix")).toBeVisible();

    await page.getByRole("link", { name: /^Practice \d+ mistakes?/u }).click();
    await page.getByRole("radio", { name: "Right answer" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect(
      page.getByRole("region", { name: "Answer feedback" }).getByText("Correct!"),
    ).toBeVisible();

    await page.getByRole("button", { name: "Leave. What you answered counts." }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Practice complete" })).toBeVisible();

    await expect
      .poll(() =>
        prisma.learningEvent.findMany({
          select: { brainPower: true, correctAnswers: true },
          where: { lessonKind: "mistakePractice", userId: user.id },
        }),
      )
      .toStrictEqual([{ brainPower: 2, correctAnswers: 1 }]);

    await expect
      .poll(() => prisma.dailyProgress.findFirst({ where: { userId: user.id } }))
      .toMatchObject({ brainPowerEarned: 2, correctAnswers: 1, lessonsCompleted: 1 });

    await page.getByRole("link", { name: "Done" }).click();

    await expect(page).toHaveURL(/\/mistakes$/u);

    // Once, not retried: the browser's old copy shows until a fresh read replaces it. Visible only,
    // since Next keeps the page it left in the DOM, hidden.
    await expect(tally(page, "2 to fix").filter({ visible: true })).toHaveCount(0, { timeout: 1 });

    await expect(tally(page, "1 to fix")).toBeVisible();

    await page.getByRole("link", { name: /^Practice \d+ mistakes?/u }).click();

    await expect(page.getByRole("heading", { name: "guess first question?" })).toBeVisible();

    await page.context().close();
  });

  test("a mistake missed in practice and the ones a stopped run never reached stay ready, in a run left open in another tab too", async ({
    browser,
  }) => {
    const { user } = await createMistakeLearner({ causes: ["trap", "guess"] });
    const page = await openAs(browser, user);

    await page.goto("/mistakes");
    await page.getByRole("link", { name: /^Practice \d+ mistakes?/u }).click();

    await expect(page.getByRole("heading", { name: "trap first question?" })).toBeVisible();

    await page.getByRole("link", { name: "Leave" }).click();

    const other = await page.context().newPage();
    await other.goto("/mistakes");
    await other.getByRole("link", { name: /^Practice \d+ mistakes?/u }).click();
    await other.getByRole("radio", { name: "Wrong answer" }).click();
    await other.getByRole("button", { name: /^Check/u }).click();

    await expect(
      other.getByRole("region", { name: "Answer feedback" }).getByText("Not quite"),
    ).toBeVisible();

    await other.getByRole("button", { name: "Leave. What you answered counts." }).click();

    await expect(other.getByRole("heading", { name: "Practice complete" })).toBeVisible();

    await other.getByRole("link", { name: "Done" }).click();

    await expect(tally(other, "2 to fix")).toBeVisible();

    await page.getByRole("link", { name: /^Practice \d+ mistakes?/u }).click();

    await expect(page.getByRole("heading", { name: "guess first question?" })).toBeVisible();

    await page.context().close();
  });

  test("a mistake made today is practiced at once, stays open after a right answer, and the run ends on Done with its score", async ({
    browser,
  }) => {
    const { drills, user } = await createMistakeLearner({ causes: ["trap"] });
    const now = new Date();

    await prisma.mistake.update({
      data: { createdAt: now, missedAt: now },
      where: { id: drills[0]!.mistake.id },
    });

    const page = await openAs(browser, user);
    await page.goto("/mistakes");
    await page.getByRole("link", { name: /^Practice \d+ mistakes?/u }).click();

    const question = page.getByRole("heading", { name: "trap first question?" });
    const feedback = page.getByRole("region", { name: "Answer feedback" });

    await expect(question).toBeVisible();

    await page.getByRole("radio", { name: "Right answer" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect(feedback.getByText("Correct!")).toBeVisible();

    await feedback.getByRole("button", { name: "Explain" }).click();
    const explain = page.getByRole("region", { name: "Explain" });

    await expect(
      explain.getByText("This question comes back another day to make sure."),
    ).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(explain).toBeHidden();
    await expect(question).toBeVisible();

    await feedback.getByRole("button", { name: "Explain" }).click();
    await explain.getByRole("button", { name: "Back" }).click();

    await expect(explain).toBeHidden();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();
    await expect(page.getByText(/mistakes? fixed/u)).toHaveCount(0);
    await expect(page.getByText(/of 1 right/u)).toBeVisible();
    await expect(page.getByRole("link", { name: /^Done/u })).toBeVisible();

    await expect
      .poll(() =>
        prisma.mistake.findUnique({
          select: { status: true },
          where: { id: drills[0]!.mistake.id },
        }),
      )
      .toStrictEqual({ status: "open" });

    await page.context().close();
  });

  test("an entry and Practice mistakes end on one edge on a computer", async ({ browser }) => {
    const { user } = await createMistakeLearner({ causes: ["trap"] });
    const page = await openAs(browser, user);
    await page.setViewportSize({ height: 900, width: 1440 });

    await page.goto("/mistakes");
    const practice = page.getByRole("link", { name: /^Practice \d+ mistakes?/u });

    await expect(practice).toBeVisible();

    const entryEnd = await page.locator('[data-slot="mistake-entry"]').first().evaluate(endEdge);

    expect(entryEnd).toBeCloseTo(await practice.evaluate(endEdge), 0);

    await page.context().close();
  });

  test("a content gap's ideas keep Start the questions on a phone's screen", async ({
    browser,
  }) => {
    const { user, drills } = await createMistakeLearner({ causes: ["gap"] });
    const drill = drills[0]!;
    const idea = "A Promise holds the result of an operation until the code that waits on it runs.";

    await prisma.lesson.update({
      data: { summary: { ideas: Array.from({ length: 6 }, () => ({ text: idea })) } },
      where: { id: drill.lesson.id },
    });

    const page = await openAs(browser, user);
    await page.setViewportSize({ height: 640, width: 360 });
    await page.goto("/mistakes/practice");

    await expect(page.getByRole("heading", { name: drill.lesson.title })).toBeVisible();

    const start = page.getByRole("button", { name: "Start the questions" });

    await expect(start).toBeInViewport();

    await start.click();

    await expect(page.getByRole("heading", { name: "gap first question?" })).toBeVisible();

    await page.context().close();
  });

  test("a skill is a pick beside its mistakes on a computer and a fold on a phone", async ({
    browser,
  }) => {
    const { user } = await createMistakeLearner({ causes: ["trap"] });
    const page = await openAs(browser, user);
    await page.setViewportSize({ height: 900, width: 1440 });

    await page.goto("/mistakes");
    const skill = page.locator('[data-slot="mistakes-inbox"] > button').first();
    const mistake = page.locator('[data-slot="mistake-entry"]').first();

    await expect(skill).toHaveAttribute("aria-current", "true");
    await expect(skill).not.toHaveAttribute("aria-expanded");

    await skill.click();

    await expect(mistake).toBeVisible();

    await page.setViewportSize({ height: 800, width: 390 });

    await expect(skill).toHaveAttribute("aria-expanded", "true");
    await expect(skill).not.toHaveAttribute("aria-current");

    await skill.click();

    await expect(skill).toHaveAttribute("aria-expanded", "false");
    await expect(mistake).toBeHidden();

    await page.context().close();
  });
});
