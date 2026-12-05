import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { countSetAside, createPastDateGoal, isoDaysFromNow, readTargetDate } from "./past-date";
import { openAs } from "./study-day";
import { routeTimeToCover } from "./time-to-cover-routes";

async function routeFoundDate({
  date,
  goalId,
  page,
}: {
  date: string;
  goalId: string;
  page: Page;
}) {
  const fittingDate = isoDaysFromNow(60);

  await routeTimeToCover(page, { goalId, time: { fittingDate, targetDate: date } });

  return fittingDate;
}

function suggestionSlot(page: Page) {
  return page.locator('[data-slot="plan-suggestion"]').filter({ visible: true });
}

test.describe("A plan whose date came with lessons left", () => {
  test("moves the date from the Plan once the learner checks it, and undo brings it back", async ({
    browser,
  }) => {
    const { date, goalId, setAside, user } = await createPastDateGoal("learn");
    const page = await openAs(browser, user);
    const fittingDate = await routeFoundDate({ date, goalId, page });

    expect(setAside).toBeGreaterThan(0);

    await page.setViewportSize({ height: 900, width: 1440 });
    await page.goto("/plan");

    const slot = suggestionSlot(page);
    const findDate = slot.getByRole("button", { exact: true, name: "Find a date" });
    await findDate.click();
    await slot.getByRole("button", { exact: true, name: "Change my plan" }).click();

    await expect(slot.getByText("Plan updated", { exact: true })).toBeVisible();
    await expect.poll(() => countSetAside(goalId)).toBe(0);
    await expect.poll(() => readTargetDate(goalId)).toBe(fittingDate);

    await slot.getByRole("button", { exact: true, name: "Undo" }).click();

    await expect(slot.getByRole("button", { exact: true, name: "Find a date" })).toBeVisible();

    await expect(readTargetDate(goalId)).resolves.toBe(date);
    await expect(countSetAside(goalId)).resolves.toBe(setAside);
  });
});
