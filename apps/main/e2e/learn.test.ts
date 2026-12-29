import { db, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getStructure } from "./anytime-mock-exams";
import { expect, test } from "./fixtures";
import { ANSWERED } from "./onboarding-fixtures";
import { goOnTo, openAs, playStudyLesson, waitForLessonStart } from "./study-flow";
import {
  CHAPTERS,
  createStudySet,
  findLearnCover,
  findLearnStart,
  seedDatedMock,
  seedMockStop,
} from "./study-set";

const RETIRED_PLAN_WORDS = /\b(?:behind|missed|catch up|days ahead|rest day|minutes a day)\b/iu;

test.describe("Learn", () => {
  test("previews the new local day without moving the goal or changing the open lesson", async ({
    browser,
  }) => {
    const storedZone = "Etc/GMT+12";
    const deviceZone = "Pacific/Kiritimati";
    const deviceDay = getDateInTimeZone({ date: new Date(), timeZone: deviceZone });
    const { goal, user } = await createStudySet({ goal: { timezone: storedZone } });

    const before = await browser.newContext({
      storageState: user.storageState,
      timezoneId: storedZone,
    });

    const first = await before.newPage();
    await first.goto("/learn");

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    await findLearnStart(first).click();
    await playStudyLesson(first);
    await goOnTo(first, "Finding the new price");
    await first.getByRole("link", { name: "Leave" }).click();

    await expect(first).toHaveURL(/\/learn$/u);

    await expect(findLearnCover(first, "Finding the new price")).toBeVisible();

    const nextHref = await findLearnStart(first).getAttribute("href");

    // The server has no test clock. Put the activity on an earlier day before opening Learn again.
    const past = new Date(
      getDateInTimeZone({ date: new Date(), timeZone: storedZone }).getTime() - 4 * MS_PER_DAY,
    );

    await first.context().close();

    await db.transaction(async (tx) => {
      await tx
        .update(tables.attempts)
        .set({ localDate: past })
        .where(eq(tables.attempts.userId, user.id));

      await tx
        .update(tables.dailyProgress)
        .set({ date: past })
        .where(eq(tables.dailyProgress.userId, user.id));

      await tx
        .update(tables.learningEvents)
        .set({ localDate: past })
        .where(eq(tables.learningEvents.userId, user.id));

      await tx
        .update(tables.studySessionBlocks)
        .set({ finishedOn: past })
        .where(matching.studySessionBlocks({ session: { goalId: goal.id } }));

      await tx
        .update(tables.studySessions)
        .set({ localDate: past })
        .where(eq(tables.studySessions.goalId, goal.id));
    });

    const context = await browser.newContext({
      storageState: user.storageState,
      timezoneId: deviceZone,
    });

    const page = await context.newPage();
    await page.goto("/learn");

    const weekday = new Intl.DateTimeFormat("en", { timeZone: "UTC", weekday: "long" }).format(
      deviceDay,
    );

    await expect(findLearnCover(page, "Finding the new price")).toBeVisible();
    await expect(findLearnStart(page)).toHaveAttribute("href", nextHref ?? "");

    await expect(page.getByRole("main")).not.toContainText(RETIRED_PLAN_WORDS, {
      useInnerText: true,
    });

    await page.getByRole("button", { name: /^(?:This week|\d+ days? this week)$/u }).click();

    await expect(page.getByText(`${weekday}: today`, { exact: true })).toBeAttached();

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(1);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ timezone: storedZone });

    await context.close();
  });

  test("a returning tab shows the new local day before Start saves the zone", async ({
    browser,
  }) => {
    const home = "Etc/GMT+12";
    const away = "Pacific/Kiritimati";
    const { goal, lesson, user } = await createStudySet({ goal: { timezone: home } });
    const context = await browser.newContext({ storageState: user.storageState, timezoneId: "" });
    const page = await context.newPage();
    const device = await context.newCDPSession(page);

    const markedToday = (timeZone: string) => {
      const day = new Intl.DateTimeFormat("en", { timeZone, weekday: "long" }).format(new Date());
      return page.getByText(`${day}: today`, { exact: true });
    };

    const savedGoal = () => db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow);

    await device.send("Emulation.setTimezoneOverride", { timezoneId: home });
    await page.goto("/learn");
    await page.getByRole("button", { exact: true, name: "This week" }).click();

    await expect(markedToday(home)).toBeAttached();

    await device.send("Emulation.setTimezoneOverride", { timezoneId: away });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

    await expect(markedToday(away)).toBeAttached();
    await expect(savedGoal()).resolves.toMatchObject({ timezone: home });

    await page.keyboard.press("Escape");
    const started = waitForLessonStart(page, lesson.id);
    await findLearnStart(page).click();
    await started;

    await expect(savedGoal()).resolves.toMatchObject({ timezone: away });

    await context.close();
  });

  test("the day's first finished lesson offers a Review, and Skip returns to the block", async ({
    browser,
  }) => {
    const { chapters, user } = await createStudySet({
      goal: { createdAt: new Date(Date.now() - 5 * MS_PER_DAY) },
    });

    const skill = chapters[1]?.skill;

    if (!skill) {
      throw new Error("Review needs a skill from this plan");
    }

    await Promise.all([
      learnerSkillFixture({
        difficulty: 5,
        due: new Date(Date.now() - MS_PER_DAY),
        lastReviewedAt: new Date(Date.now() - 3 * MS_PER_DAY),
        reps: 2,
        skillId: skill.id,
        stability: 3,
        state: "learning",
        userId: user.id,
      }),
      // A Review comes only with its ten questions.
      ...Array.from({ length: 10 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: skill.id }),
      ),
    ]);

    const page = await openAs(browser, user);
    await page.goto("/learn");

    const review = findLearnCover(page, "Review");

    await expect(findLearnStart(page)).toBeVisible();
    await expect(review).toBeHidden();

    await findLearnStart(page).click();
    await playStudyLesson(page);
    await goOnTo(page, "Review");

    const learn = await page.context().newPage();
    await learn.goto("/learn");

    await expect(findLearnCover(learn, "Review")).toBeVisible();
    await expect(learn.getByRole("button", { exact: true, name: "Skip" })).toBeVisible();

    await expect(
      learn.getByRole("link", { name: /^Discounts in your head\s*Done$/u }),
    ).toHaveAttribute("href", /\/learn\/[^?]+\?from=%2Flearn$/u);

    await learn.close();

    await page.getByRole("button", { name: "More options for Review" }).click();
    await page.getByRole("menuitem", { name: "Skip this review" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Finding the new price" }),
    ).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await playStudyLesson(page);
    await goOnTo(page, "Comparing discounts");
    await page.getByRole("link", { name: "Leave" }).click();

    await expect(findLearnCover(page, "Comparing discounts")).toBeVisible();
    await expect(review).toBeHidden();

    await expect(page.getByRole("main")).not.toContainText(RETIRED_PLAN_WORDS, {
      useInnerText: true,
    });
  });

  test("a plan saved by the previous release opens its path and starts a lesson", async ({
    browser,
  }) => {
    const { goal, lesson, plan, user } = await createStudySet({
      goal: { details: { answered: [...ANSWERED, "placement"] } },
      legacy: true,
    });

    const readPlan = () =>
      db.query.plans
        .findFirst({ where: { id: plan.id }, with: { items: { orderBy: { position: "asc" } } } })
        .then(foundRow);

    const before = await readPlan();
    const withdrawn = CHAPTERS[0].lessons[1];
    const page = await openAs(browser, user);
    const main = page.getByRole("main");

    await page.goto("/plan");

    const path = main.getByRole("region", { name: "Your path" });

    await expect(path.getByText("Percentages", { exact: true })).toBeVisible();
    await expect(main).not.toContainText(RETIRED_PLAN_WORDS, { useInnerText: true });

    await page.goto("/learn");

    await expect(main.getByRole("heading", { level: 1, name: "Percentages" })).toBeVisible();
    await expect(findLearnCover(page, lesson.title)).toBeVisible();
    await expect(main.getByText(withdrawn, { exact: true })).toBeHidden();
    await expect(main).not.toContainText(RETIRED_PLAN_WORDS, { useInnerText: true });
    await expect(readPlan()).resolves.toStrictEqual(before);

    const started = waitForLessonStart(page, lesson.id);
    await findLearnStart(page).click();

    const response = await started;

    expect(response.ok()).toBe(true);

    await expect
      .poll(readPlan)
      .toMatchObject({
        inputsKey: expect.stringMatching(/^stages:/u),
        items: expect.arrayContaining([
          expect.objectContaining({ lessonId: lesson.id, stage: 1, status: "todo" }),
        ]),
      });

    const saved = await readPlan();

    expect(saved.items.map((item) => item.titleSnapshot)).not.toContain(withdrawn);

    await playStudyLesson(page);

    await expect
      .poll(() =>
        db.query.studySessionBlocks.findFirst({
          where: { lessonId: lesson.id, session: { goalId: goal.id } },
        }),
      )
      .toMatchObject({ status: "completed" });
  });
});

/** An exam learner on Plus whose mock is due as `seedMock` puts it. */
async function createMockLearner(seedMock: (goalId: string) => Promise<unknown>) {
  const blueprint = await examBlueprintFixture({ structure: getStructure({ written: false }) });
  const learner = await createStudySet({ goal: { examBlueprintId: blueprint.id, kind: "exam" } });

  await Promise.all([
    seedMock(learner.goal.id),
    subscriptionFixture({ referenceId: learner.user.id }),
  ]);

  return learner;
}

test("a mock comes before the stage's lessons and skipping it leaves them next", async ({
  browser,
}) => {
  const { goal, lesson, user } = await createMockLearner(seedMockStop);

  const page = await openAs(browser, user);
  await page.goto("/learn");

  await expect(findLearnCover(page, /^Mock exam\b/u)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Percentages" })).toBeVisible();
  await expect(page.getByRole("link", { exact: true, name: "Start" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(findLearnCover(page, lesson.title)).toBeVisible();
  await expect(page.getByRole("button", { exact: true, name: "Skip" })).toBeHidden();

  await expect(
    db.query.studySessionBlocks
      .findFirst({
        where: {
          RAW: (row) => jsonAt(row.payload, ["longTask", "kind"]).eq("mock"),
          session: { goalId: goal.id },
        },
      })
      .then(foundRow),
  ).resolves.toMatchObject({ startedAt: null, status: "skipped" });
});

test("a mock the learner dated comes before their lessons, and Later keeps it for tomorrow", async ({
  browser,
}) => {
  const { goal, lesson, user } = await createMockLearner(seedDatedMock);

  const page = await openAs(browser, user);
  await page.goto("/learn");

  await expect(findLearnCover(page, /^Mock exam/u)).toBeVisible();
  // The stage's own lessons stay in sight under it.
  await expect(page.getByRole("link", { name: lesson.title })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Start" }).click();
  const upNext = page.locator('[data-slot="next-stop"]');

  await expect(upNext).toContainText("Mock exam");

  await page.getByRole("button", { exact: true, name: "Later" }).click();

  await expect(upNext).toContainText(lesson.title);

  await page.goto("/learn");

  await expect(findLearnCover(page, lesson.title)).toBeVisible();

  const tomorrow = new Date(Date.now() + MS_PER_DAY).toISOString().slice(0, "YYYY-MM-DD".length);

  await expect(
    db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
  ).resolves.toMatchObject({ settings: { mocks: { turns: [{ from: tomorrow }] } } });
});

test("Learn opens the written day for a decision and moving it leaves the clock stopped", async ({
  browser,
}) => {
  const exam = getStructure({ written: true });

  const blueprint = await examBlueprintFixture({
    structure: {
      ...exam,
      mock: {
        ...exam.mock,
        sections: [
          {
            day: 1,
            kind: "written",
            minutes: 210,
            name: "Written test",
            questions: null,
            tasks: [{ count: 2, description: "Explain the ruling", key: "case", lines: 30 }],
          },
          { day: 2, kind: "objective", minutes: 30, name: "Mathematics", questions: 8 },
        ],
        timeLimitMinutes: 240,
      },
    },
  });

  const { goal, lesson, user } = await createStudySet({
    goal: { examBlueprintId: blueprint.id, kind: "exam", title: "Public service exam" },
  });

  await Promise.all([seedMockStop(goal.id), subscriptionFixture({ referenceId: user.id })]);

  const page = await openAs(browser, user);

  try {
    await page.goto("/learn");

    await expect(findLearnCover(page, /^Written test\b/u)).toBeVisible();

    await findLearnStart(page).click();
    const intro = page.locator('[data-slot="next-stop"]');

    await expect(intro).toContainText("Written test");
    await expect(intro).toContainText("2 × Explain the ruling");
    await expect(intro).toContainText(/3\s*hr\s*30\s*min/u);
    await expect(page.getByRole("button", { exact: true, name: "Start" })).toBeEnabled();

    await page.getByRole("button", { name: "Do the next lessons first" }).click();

    await expect(intro).toContainText(lesson.title);

    await page.goto("/learn");

    await expect(findLearnCover(page, lesson.title)).toBeVisible();

    await expect(db.$count(tables.mockExams, eq(tables.mockExams.goalId, goal.id))).resolves.toBe(
      0,
    );

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ requestedMock: null });
  } finally {
    await page.context().close();
  }
});
