import { prisma } from "@zoonk/db";
import { daysAfterLearnerToday } from "@zoonk/testing/fixtures/goals";
import { expect, test } from "./fixtures";
import { openAs, playStudyLesson } from "./study-flow";
import { createStudySet, findTodayStart } from "./study-set";

test("after the exam, Keep studying opens the existing next lesson", async ({ browser }) => {
  const targetDate = daysAfterLearnerToday({ days: -3, timeZone: "UTC" });
  const { goal, lesson, user } = await createStudySet({ goal: { kind: "exam", targetDate } });
  const page = await openAs(browser, user);
  await page.goto("/today");

  await expect(
    page.getByText("Your exam is over. Keep studying, or archive this goal?"),
  ).toBeVisible();

  const keepStudying = page.getByRole("button", { exact: true, name: "Keep studying" });
  await keepStudying.click();

  await expect(keepStudying).toBeHidden();
  await expect(page.getByRole("link", { exact: true, name: lesson.title })).toBeVisible();

  await expect(prisma.goal.findUnique({ where: { id: goal.id } })).resolves.toMatchObject({
    targetDate,
  });

  await findTodayStart(page).click();
  await playStudyLesson(page);
});
