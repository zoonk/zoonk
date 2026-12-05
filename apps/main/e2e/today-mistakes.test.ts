import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionBlockFixture } from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { pressAnswerKey } from "./answer-key";
import { expect, test } from "./fixtures";
import { createStudyDay, openAs, pressThrough, waitForLessonStart } from "./study-day";

const MISSED_QUESTION = "Which price is 20% off 50?";

/** A saved day the plan led with the learner's mistakes and a lesson they keep missing. */
async function createMistakesDay() {
  const day = await createStudyDay({ reviewDone: true });
  const skill = await skillFixture({ name: `Percent off ${randomUUID()}` });

  const item = await itemFixture({
    content: choiceItemContent(MISSED_QUESTION),
    skillId: skill.id,
  });

  const mistake = await mistakeFixture({
    createdAt: new Date(Date.now() - MS_PER_DAY * 2),
    itemId: item.id,
    skillId: skill.id,
    snapshot: { answer: "Wrong answer", question: MISSED_QUESTION },
    userId: day.user.id,
  });

  await Promise.all([
    studySessionBlockFixture({
      estimatedMinutes: 1,
      kind: "practice",
      payload: { mistakeIds: [mistake.id], skillIds: [skill.id] },
      position: 3,
      sessionId: day.session.id,
    }),
    studySessionBlockFixture({
      estimatedMinutes: 3,
      kind: "learn",
      lessonId: day.lesson.id,
      payload: { returning: "again", skillIds: [skill.id], title: "Percent off, again" },
      position: 4,
      sessionId: day.session.id,
    }),
  ]);

  return day;
}

/** A saved day with a drill on one rule the learner keeps getting wrong. */
async function createPatternDay() {
  const day = await createStudyDay({ reviewDone: true });

  const pattern = await prisma.mistakePattern.create({
    data: {
      content: {
        contrast: [{ example: "since 2020", label: "since + when it started" }],
        drill: [
          {
            answer: "since",
            feedback: "When it started.",
            options: ["since", "for", "from"],
            sentence: "I've lived here ___ 2020.",
            translation: "Moro aqui desde 2020.",
          },
        ],
        examples: [],
        rule: "Started in the past and still true? Use have + past participle.",
      },
      goalId: day.goal.id,
      kind: "pattern",
      language: "en",
      model: "e2e",
      promptVersion: "e2e",
      runId: "e2e",
      title: "since and for",
      userId: day.user.id,
    },
  });

  await studySessionBlockFixture({
    estimatedMinutes: 3,
    kind: "practice",
    payload: { patternId: pattern.id, title: pattern.title },
    position: 3,
    sessionId: day.session.id,
  });

  return day;
}

test.describe("Today's mistakes", () => {
  test("can skip today's notebook block, put it back after reload, and skip it from practice", async ({
    browser,
  }) => {
    const { user } = await createMistakesDay();
    const page = await openAs(browser, user);
    await page.goto("/today");

    const options = page.getByRole("button", { name: "More options for Fix 1 mistake" });
    const fold = page.getByRole("button", { name: "1 done · 1 skipped" });
    const start = page.getByRole("button", { exact: true, name: "Fix 1 mistake" });

    await options.click();
    await page.getByRole("menuitem", { name: "Skip this practice for today" }).click();

    await expect(fold).toBeFocused();
    await expect(start).toHaveCount(0);

    await page.reload();
    await fold.click();
    await options.click();
    await page.getByRole("menuitem", { name: "Put back today" }).click();

    await expect(start).toBeVisible();
    await expect(options).toBeFocused();

    await start.click();

    await expect(page.getByRole("heading", { name: MISSED_QUESTION })).toBeVisible();

    await page.getByRole("button", { name: "Question options" }).click();
    await page.getByRole("menuitem", { name: "Skip this practice for today" }).click();

    await expect(page).toHaveURL(/\/today$/u);
    await expect(fold).toBeVisible();

    await page.context().close();
  });

  test("a day's mistakes row opens their practice and goes on to the day's next stop with the row done", async ({
    browser,
  }) => {
    const { lesson, user } = await createMistakesDay();
    const page = await openAs(browser, user);
    await page.goto("/today");

    const mistakesRow = page.getByRole("listitem").filter({ hasText: "Fix 1 mistake" });

    await expect(mistakesRow).toBeVisible();

    await expect(
      page.getByRole("listitem").filter({ hasText: "Percent off, again" }),
    ).toBeVisible();

    await mistakesRow.getByRole("button", { exact: true, name: "Fix 1 mistake" }).click();

    await expect(page.getByRole("heading", { name: MISSED_QUESTION })).toBeVisible();

    await page.getByRole("radio", { name: "Right answer" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect(
      page
        .getByRole("region", { name: "Answer feedback" })
        .getByText("Mistake fixed", { exact: false }),
    ).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Practice again/u })).toHaveCount(0);

    // The day's next stop follows in the story itself, as after its other blocks.
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect(page.getByRole("button", { name: "Stop for today" })).toBeVisible();
    await expect(page).toHaveURL(/\/mistakes\/practice\?/u);

    const started = waitForLessonStart(page, lesson.id);
    await page.getByRole("button", { name: /^Start/u }).click();

    await expect(page).toHaveURL(new RegExp(`/learn/${lesson.id}\\?session=`, "u"));

    await started;

    await page.goto("/today");
    await page.getByRole("button", { name: "2 done" }).click();

    await expect(
      page.getByRole("listitem").filter({ hasText: "Fix 1 mistake, done" }),
    ).toBeVisible();

    await page.context().close();
  });

  test("after a lesson's story, Up next shows the day's mistakes before opening their practice", async ({
    browser,
  }) => {
    const { lesson, session, user } = await createMistakesDay();

    await prisma.studySessionBlock.updateMany({
      data: { status: "completed" },
      where: { kind: "practice", position: 2, sessionId: session.id },
    });

    const page = await openAs(browser, user);
    await page.goto("/today");

    const started = waitForLessonStart(page, lesson.id);
    await page.getByRole("link", { exact: true, name: lesson.title }).click();

    await expect(page.getByText('What does the electron "cloud" show?')).toBeVisible();

    const right = page.getByRole("radio", {
      name: "Where the electron is most likely to be found",
    });

    await pressAnswerKey(page, right);
    await page.keyboard.press("Enter");

    await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

    await started;
    await page.keyboard.press("Enter");

    const stop = page.getByRole("button", { name: "Stop for today" });

    await pressThrough(
      page,
      () => page.getByRole("button", { name: /^Continue/u }).click({ timeout: 1000 }),
      stop,
    );

    await expect(page.getByRole("heading", { name: "Fix 1 mistake" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/learn/${lesson.id}\\?`, "u"));

    await page.getByRole("button", { name: /^Start/u }).click();

    await expect(page).toHaveURL(/\/mistakes\/practice\?blockId=/u);
    await expect(page.getByRole("heading", { name: MISSED_QUESTION })).toBeVisible();

    await page.context().close();
  });

  test("a day's pattern row opens its drill and goes on to the day's next stop with the row done", async ({
    browser,
  }) => {
    const { user } = await createPatternDay();
    const page = await openAs(browser, user);
    await page.goto("/today");

    const patternRow = page.getByRole("listitem").filter({ hasText: "Practice: since and for" });

    await patternRow.getByRole("button", { exact: true, name: "Practice: since and for" }).click();

    // The drill opens on its own screen; Today also has a row named "Practice".
    await expect(page).toHaveURL(/\/pattern\/[\w-]+\?session=/u);

    await page.getByRole("button", { exact: true, name: "Practice" }).click();
    await page.getByRole("radio", { name: "since" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^See result/u }).click();

    await expect(page.getByRole("heading", { name: "Practice done" })).toBeVisible();

    await page.getByRole("link", { name: /^Continue/u }).click();

    await expect(page).toHaveURL(/\/session$/u);
    await expect(page.getByRole("button", { name: "Stop for today" })).toBeVisible();

    await page.goto("/today");
    await page.getByRole("button", { name: "2 done" }).click();

    await expect(
      page.getByRole("listitem").filter({ hasText: "Practice: since and for, done" }),
    ).toBeVisible();

    await page.context().close();
  });
});
