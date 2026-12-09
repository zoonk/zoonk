import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { expect, test } from "./fixtures";

test.describe("Today", () => {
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
    await page.getByRole("button", { name: /^(?:This week|\d+ days? this week)$/u }).click();

    await expect(page.getByText(`${weekday}: today`, { exact: true })).toBeAttached();
    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);

    await context.close();
  });
});
