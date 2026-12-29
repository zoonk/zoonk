import { db } from "@zoonk/db";
import { daysAfterLearnerToday } from "@zoonk/testing/fixtures/goals";
import { expect, test } from "./fixtures";
import { openAs, playStudyLesson } from "./study-flow";
import { createStudySet, findLearnCover, findLearnStart } from "./study-set";

test("after the exam, Keep studying opens the existing next lesson", async ({ browser }) => {
  const targetDate = daysAfterLearnerToday({ days: -3, timeZone: "UTC" });
  const { goal, lesson, user } = await createStudySet({ goal: { kind: "exam", targetDate } });
  const page = await openAs(browser, user);
  await page.goto("/learn");

  await expect(page.getByRole("heading", { name: "Your exam is over" })).toBeVisible();

  const keepStudying = page.getByRole("button", { exact: true, name: "Keep studying" });
  await keepStudying.click();

  await expect(keepStudying).toBeHidden();
  await expect(findLearnCover(page, lesson.title)).toBeVisible();

  await expect(db.query.goals.findFirst({ where: { id: goal.id } })).resolves.toMatchObject({
    targetDate,
  });

  await findLearnStart(page).click();
  await playStudyLesson(page);
});
