import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { expect, test } from "./fixtures";
import { carryLessons, openAs } from "./study-day";

const DAYS_PER_WEEK = 7;

test.describe("Today without a session to start", () => {
  test("follows a different device zone through the action and shows its day", async ({
    browser,
  }) => {
    const user = await createE2EUser(getBaseURL());
    const deviceZone = "Pacific/Kiritimati";
    const deviceDay = getDateInTimeZone({ date: new Date(), timeZone: deviceZone });
    const storedZone = "Etc/GMT+12";

    const goal = await goalFixture({
      targetDate: new Date(deviceDay.getTime() + 10 * MS_PER_DAY),
      timezone: storedZone,
      userId: user.id,
    });

    const { lesson } = await playableLessonFixture({ steps: ["check"] });

    await Promise.all([
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
      planFixture({ goalId: goal.id, items: [{ lessonId: lesson.id }] }),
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

    // The saved zone brings another day, which starts Today over; the week sheet opens on that day.
    await page.reload();
    await page.getByRole("button", { name: /days? studied this week$/u }).click();

    await expect(page.getByText(`${weekday}: today`, { exact: true })).toBeAttached();
    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);

    await context.close();
  });

  test("Keep learning on a rest day adds the plan's next lessons, those earlier days left first, and opens the first", async ({
    browser,
  }) => {
    const user = await createE2EUser(getBaseURL());
    const goal = await goalFixture({ dailyMinutes: 10, timezone: "UTC", userId: user.id });
    const today = toUTCMidnight(new Date());

    const weekdayMinutes = Array.from({ length: DAYS_PER_WEEK }, (_, weekday) =>
      weekday === today.getUTCDay() ? 0 : goal.dailyMinutes,
    );

    const [session, upcoming] = await Promise.all([
      studySessionFixture({ goalId: goal.id, plannedMinutes: 0, userId: user.id }),
      Promise.all(
        ["Next lesson 1", "Next lesson 2"].map((title) =>
          playableLessonFixture({ lesson: { estimatedMinutes: 3, title }, steps: ["check"] }),
        ),
      ),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    await planFixture({
      goalId: goal.id,
      items: upcoming.map(({ lesson }, index) => ({
        lessonId: lesson.id,
        position: 3 + index,
        scheduledFor: new Date(today.getTime() + 2 * MS_PER_DAY),
        titleSnapshot: lesson.title,
      })),
      settings: { weekdayMinutes },
    });

    const missed = await carryLessons({ count: 2, goalId: goal.id });

    const page = await openAs(browser, user);
    await page.goto("/today");

    const keepLearning = page.getByRole("button", { name: "Keep learning" });

    await keepLearning.click();

    await expect(page).toHaveURL(new RegExp(`/learn/${missed[0]?.id}\\?session=`, "u"));
    await expect(page.getByText('What does the electron "cloud" show?')).toBeVisible();

    await expect(
      prisma.studySessionBlock.findMany({
        orderBy: { position: "asc" },
        select: { kind: true, lessonId: true },
        where: { sessionId: session.id },
      }),
    ).resolves.toStrictEqual(
      [...missed, ...upcoming.map(({ lesson }) => lesson)].map((lesson) => ({
        kind: "learn",
        lessonId: lesson.id,
      })),
    );

    await page.context().close();
  });
});
