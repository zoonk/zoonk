import { randomUUID } from "node:crypto";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { and, countRows, prisma } from "@zoonk/db";
import { type Page, expect, test } from "./fixtures";
import { goOnTo, openAs, playStudyLesson } from "./study-flow";
import { createStudySet, findTodayStart } from "./study-set";

/** `startedLessonId` is a lesson the learner started elsewhere, such as the Library, with one of them. */
async function useUpFreeLessons(userId: string, startedLessonId?: string) {
  await prisma.orm.public.UsageRecord.createAndCount(
    Array.from({ length: getFreePlanLimits().lessonsPer30Days ?? 0 }, (_, index) => ({
      countedAt: new Date(),
      kind: "lessonStart" as const,
      targetId: (index === 0 && startedLessonId) || randomUUID(),
      userId,
    })),
  );
}

async function expectUsedUp(page: Page) {
  await expect(
    page.getByRole("heading", { level: 1, name: "You’ve used your free lessons" }),
  ).toBeVisible();

  await expect(page.getByRole("link", { name: /^Subscribe/u })).toBeVisible();
}

test.describe("A free learner out of lessons", () => {
  test("offers Subscribe on Today and explains the limit on the locked lesson", async ({
    browser,
  }) => {
    const { goal, user } = await createStudySet();
    await useUpFreeLessons(user.id);
    const page = await openAs(browser, user);

    await page.goto("/session");
    await expectUsedUp(page);

    await page.getByRole("link", { name: "Leave" }).click();

    await expect(page).toHaveURL((url) => url.pathname === "/today");

    await expect(page.getByRole("link", { name: /^Subscribe/u })).toHaveAttribute(
      "href",
      /\/subscription$/u,
    );

    await expect(findTodayStart(page)).toHaveCount(0);

    await page.getByRole("link", { name: /^Discounts in your head/u }).click();

    await expect(page).toHaveURL((url) => url.pathname === "/session");

    await expectUsedUp(page);

    await expect(
      countRows(
        prisma.orm.public.StudySessionBlock.where((row) =>
          and(
            row.session.some((session) => session.goalId.eq(goal.id)),
            row.startedAt.isNotNull(),
          ),
        ),
      ),
    ).resolves.toBe(0);

    await page.context().close();
  });

  test("still opens from Today a lesson they started in the Library", async ({ browser }) => {
    const { lesson, user } = await createStudySet();
    await useUpFreeLessons(user.id, lesson.id);
    const page = await openAs(browser, user);

    await page.goto("/today");
    await findTodayStart(page).click();
    await playStudyLesson(page);
    await goOnTo(page, "You’ve used your free lessons");
    await page.getByRole("button", { name: "More options for Finding the new price" }).click();
    await page.getByRole("menuitem", { name: "Skip this lesson" }).click();

    await expect(
      page.getByRole("button", { name: "More options for Comparing discounts" }),
    ).toBeVisible();

    await expectUsedUp(page);

    await page.context().close();
  });
});
