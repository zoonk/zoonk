import { db, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getStructure } from "./anytime-mock-exams";
import { expect, test } from "./fixtures";
import { ANSWERED } from "./onboarding-fixtures";
import { goOnTo, openAs, playStudyLesson, waitForLessonStart } from "./study-flow";
import { CHAPTERS, createStudySet, findTodayStart, seedDatedMock, seedMockStop } from "./study-set";

const RETIRED_PLAN_WORDS = /\b(?:behind|missed|catch up|days ahead|rest day|minutes a day)\b/iu;

test.describe("Today", () => {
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
    await first.goto("/today");

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    await findTodayStart(first).click();
    await playStudyLesson(first);
    await goOnTo(first, "Finding the new price");
    await first.getByRole("link", { name: "Leave" }).click();

    await expect(first).toHaveURL(/\/today$/u);

    const nextLesson = first.getByRole("link", { name: "Finding the new price" });
    const nextHref = await nextLesson.getAttribute("href");

    // The server has no test clock. Put the activity on an earlier day before opening Today again.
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
    await page.goto("/today");

    const weekday = new Intl.DateTimeFormat("en", { timeZone: "UTC", weekday: "long" }).format(
      deviceDay,
    );

    await expect(page.getByRole("heading", { name: "Stage 1, 1 of 9 lessons" })).toBeVisible();

    await expect(page.getByRole("link", { name: "Finding the new price" })).toHaveAttribute(
      "href",
      nextHref ?? "",
    );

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
    await page.goto("/today");
    await page.getByRole("button", { exact: true, name: "This week" }).click();

    await expect(markedToday(home)).toBeAttached();

    await device.send("Emulation.setTimezoneOverride", { timezoneId: away });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

    await expect(markedToday(away)).toBeAttached();
    await expect(savedGoal()).resolves.toMatchObject({ timezone: home });

    await page.keyboard.press("Escape");
    const started = waitForLessonStart(page, lesson.id);
    await findTodayStart(page).click();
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

    await learnerSkillFixture({
      difficulty: 5,
      due: new Date(Date.now() - MS_PER_DAY),
      lastReviewedAt: new Date(Date.now() - 3 * MS_PER_DAY),
      reps: 2,
      skillId: skill.id,
      stability: 3,
      state: "learning",
      userId: user.id,
    });

    const page = await openAs(browser, user);
    await page.goto("/today");

    const review = page
      .getByRole("region", { name: "Percentages" })
      .getByText("Review", { exact: true });

    await expect(review).toBeHidden();

    await findTodayStart(page).click();
    await playStudyLesson(page);
    await goOnTo(page, "Review");

    const today = await page.context().newPage();
    await today.goto("/today");

    await expect(
      today
        .getByRole("region", { name: "Percentages" })
        .getByRole("button", { name: /^Review\b/u }),
    ).toBeVisible();

    await expect(
      today.getByRole("link", { name: /^Discounts in your head\s*, done$/u }),
    ).toHaveAttribute("href", /\/learn\/[^?]+\?from=%2Ftoday$/u);

    await today.close();

    await page.getByRole("button", { name: "More options for Review" }).click();
    await page.getByRole("menuitem", { name: "Skip this review" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Finding the new price" }),
    ).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Start" }).click();
    await playStudyLesson(page);
    await goOnTo(page, "Comparing discounts");
    await page.getByRole("link", { name: "Leave" }).click();

    await expect(page.getByRole("heading", { name: "Stage 1, 2 of 9 lessons" })).toBeVisible();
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

    expect(before).toMatchObject({
      inputsKey: expect.stringMatching(/^path:/u),
      items: expect.arrayContaining([
        expect.objectContaining({ lessonId: lesson.id, stage: null }),
        expect.objectContaining({ stage: null, titleSnapshot: withdrawn }),
      ]),
    });

    await page.goto("/plan");

    const path = main.getByRole("region", { name: "Your path" });

    await expect(path.getByText("Percentages", { exact: true })).toBeVisible();
    await expect(main).not.toContainText(RETIRED_PLAN_WORDS, { useInnerText: true });

    await page.goto("/today");

    const set = main.getByRole("region", { name: "Percentages" });

    await expect(main.getByRole("heading", { name: /^Stage 1, 0 of \d+ lessons$/u })).toBeVisible();
    await expect(set.getByRole("link", { name: lesson.title })).toBeVisible();
    await expect(main.getByText(withdrawn, { exact: true })).toBeHidden();
    await expect(main).not.toContainText(RETIRED_PLAN_WORDS, { useInnerText: true });
    await expect(readPlan()).resolves.toStrictEqual(before);

    const started = waitForLessonStart(page, lesson.id);
    await findTodayStart(page).click();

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

test("a mock is its own stop and skipping it opens the next lessons", async ({ browser }) => {
  const blueprint = await examBlueprintFixture({ structure: getStructure({ written: false }) });

  const { goal, lesson, user } = await createStudySet({
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
  });

  await Promise.all([
    seedMockStop(goal.id),
    db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
  ]);

  const page = await openAs(browser, user);
  await page.goto("/today");

  await expect(
    page.getByRole("link", { name: /^Mock exam\b.*, counts toward a mission$/u }),
  ).toBeVisible();

  await expect(page.getByText("Then: Percentages", { exact: true })).toBeHidden();
  await expect(page.getByRole("link", { exact: true, name: "Start" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(page.getByRole("region", { name: "Percentages" })).toBeVisible();
  await expect(page.getByRole("link", { name: lesson.title })).toBeVisible();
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
  const blueprint = await examBlueprintFixture({ structure: getStructure({ written: false }) });

  const { goal, lesson, user } = await createStudySet({
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
  });

  await Promise.all([
    seedDatedMock(goal.id),
    db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
  ]);

  const page = await openAs(browser, user);
  await page.goto("/today");

  await expect(page.getByRole("link", { name: lesson.title })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Start" }).click();
  const upNext = page.locator('[data-slot="next-stop"]');

  await expect(upNext).toContainText("Mock exam");

  await page.getByRole("button", { exact: true, name: "Later" }).click();

  await expect(upNext).toContainText(lesson.title);

  await page.goto("/today");

  await expect(page.getByRole("link", { name: lesson.title })).toBeVisible();

  await expect(
    page
      .getByRole("region", { name: "Your next lessons" })
      .getByRole("link", { name: /^Mock exam/u }),
  ).toBeHidden();

  const tomorrow = new Date(Date.now() + MS_PER_DAY).toISOString().slice(0, "YYYY-MM-DD".length);

  await expect(
    db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
  ).resolves.toMatchObject({ settings: { mocks: { turns: [{ from: tomorrow }] } } });
});

test("Today opens the written day for a decision and moving it leaves the clock stopped", async ({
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

  await Promise.all([
    seedMockStop(goal.id),
    db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
  ]);

  const page = await openAs(browser, user);

  try {
    await page.goto("/today");
    await page.getByRole("link", { name: /^Written test\b/u }).click();
    const intro = page.locator('[data-slot="next-stop"]');

    await expect(intro).toContainText("Written test");
    await expect(intro).toContainText("2 × Explain the ruling");
    await expect(intro).toContainText(/3\s*hr\s*30\s*min/u);
    await expect(page.getByRole("button", { exact: true, name: "Start" })).toBeEnabled();

    await page.getByRole("button", { name: "Do the next lessons first" }).click();

    await expect(intro).toContainText(lesson.title);

    await page.goto("/today");

    await expect(page.getByRole("link", { name: lesson.title })).toBeVisible();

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
