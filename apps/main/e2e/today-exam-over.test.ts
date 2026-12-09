import { expect, test } from "./fixtures";
import { countSetAside, createPastDateGoal } from "./past-date";
import { REPLAN_TIMEOUT_MS } from "./plan-timeouts";
import { openAs } from "./study-day";

test.describe("After an exam's date, with lessons left", () => {
  test("Keep studying puts the lessons back on the plan", async ({ browser }) => {
    const { goalId, setAside, user } = await createPastDateGoal("exam");
    const page = await openAs(browser, user);

    expect(setAside).toBeGreaterThan(0);

    await page.goto("/today");

    await expect(
      page.getByText("Your exam is over. Keep studying, or archive this goal?"),
    ).toBeVisible();

    const keepStudying = page.getByRole("button", { exact: true, name: "Keep studying" });
    await keepStudying.click();

    await expect(keepStudying).toBeHidden({ timeout: REPLAN_TIMEOUT_MS });
    expect(await countSetAside(goalId)).toBe(0);
  });
});
