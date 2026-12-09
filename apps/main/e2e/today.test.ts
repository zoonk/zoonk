import { prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getStructure } from "./anytime-mock-exams";
import { expect, test } from "./fixtures";
import { ANSWERED } from "./onboarding-fixtures";
import { goOnTo, openAs, playStudyLesson } from "./study-flow";
import { createStudySet, findTodayStart, seedMockStop } from "./study-set";

const RETIRED_PLAN_WORDS = /\b(?:behind|missed|catch up|days ahead|rest day|minutes a day)\b/iu;

test.describe("Today", () => {
  test("a different local day updates the week and keeps the same open lesson", async ({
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

    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);

    await findTodayStart(first).click();
    await playStudyLesson(first);
    await goOnTo(first, "Finding the new price");
    await first.getByRole("link", { name: "Leave" }).click();

    await expect(first).toHaveURL(/\/today$/u);

    const nextLesson = first.getByRole("link", { exact: true, name: "Finding the new price" });
    const nextHref = await nextLesson.getAttribute("href");

    // The server has no test clock. Put the activity on an earlier day before opening Today again.
    const past = new Date(
      getDateInTimeZone({ date: new Date(), timeZone: storedZone }).getTime() - 4 * MS_PER_DAY,
    );

    await first.context().close();

    await prisma.$transaction([
      prisma.attempt.updateMany({ data: { localDate: past }, where: { userId: user.id } }),
      prisma.studySessionBlock.updateMany({
        data: { finishedOn: past },
        where: { session: { goalId: goal.id } },
      }),
      prisma.studySession.updateMany({ data: { localDate: past }, where: { goalId: goal.id } }),
    ]);

    const context = await browser.newContext({
      storageState: user.storageState,
      timezoneId: deviceZone,
    });

    const page = await context.newPage();
    await page.goto("/today");

    await expect
      .poll(async () => {
        const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
        return saved.timezone;
      })
      .toBe(deviceZone);

    const weekday = new Intl.DateTimeFormat("en", { timeZone: "UTC", weekday: "long" }).format(
      deviceDay,
    );

    await expect(page.getByRole("img", { name: "1 of 3 done" })).toBeVisible();

    await expect(
      page.getByRole("link", { exact: true, name: "Finding the new price" }),
    ).toHaveAttribute("href", nextHref ?? "");

    await expect(page.getByRole("main")).not.toContainText(RETIRED_PLAN_WORDS, {
      useInnerText: true,
    });

    await page.getByRole("button", { name: /^(?:This week|\d+ days? this week)$/u }).click();

    await expect(page.getByText(`${weekday}: today`, { exact: true })).toBeAttached();
    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(1);

    await context.close();
  });

  test("the day's first finished lesson offers a Review, and Skip returns to the set", async ({
    browser,
  }) => {
    const { chapters, user } = await createStudySet({
      goal: { createdAt: new Date(Date.now() - 5 * MS_PER_DAY) },
    });

    const item = chapters[1]?.items[0];

    if (!item) {
      throw new Error("Review needs a question from this plan");
    }

    await mistakeFixture({
      createdAt: new Date(Date.now() - 3 * MS_PER_DAY),
      itemId: item.id,
      skillId: item.skillId,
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

    await expect(page.getByRole("img", { name: "2 of 3 done" })).toBeVisible();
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

    const page = await openAs(browser, user);

    await page.goto("/plan");

    await expect(page.getByRole("heading", { name: "Your path" })).toBeVisible();

    await expect(
      page.getByText("Percentages", { exact: true }).filter({ visible: true }),
    ).toBeVisible();

    await expect(page.getByRole("main")).not.toContainText(RETIRED_PLAN_WORDS, {
      useInnerText: true,
    });

    await page.goto("/today");

    await expect(page.getByRole("img", { name: "0 of 3 done" })).toBeVisible();
    await expect(prisma.planItem.count({ where: { planId: plan.id } })).resolves.toBe(0);

    await expect(prisma.plan.findUnique({ where: { id: plan.id } })).resolves.toMatchObject({
      inputsKey: "dated-layout",
    });

    await findTodayStart(page).click();
    await playStudyLesson(page);

    await expect
      .poll(() =>
        prisma.studySessionBlock.findFirst({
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
    prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    }),
  ]);

  const page = await openAs(browser, user);
  await page.goto("/today");

  await expect(page.getByRole("button", { name: /^Mock exam\b/u })).toBeVisible();
  await expect(page.getByText("Then: Percentages", { exact: true })).toBeVisible();
  await expect(findTodayStart(page)).toHaveAccessibleName("Start");

  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(page.getByRole("region", { name: "Percentages" })).toBeVisible();
  await expect(page.getByRole("link", { exact: true, name: lesson.title })).toBeVisible();
  await expect(page.getByRole("button", { exact: true, name: "Skip" })).toBeHidden();

  await expect(
    prisma.goalSetStop.findFirstOrThrow({ where: { kind: "mock", set: { goalId: goal.id } } }),
  ).resolves.toMatchObject({ blockId: null, status: "skipped" });
});
