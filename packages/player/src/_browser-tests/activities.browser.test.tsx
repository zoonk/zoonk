import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { checkActivity, expectVerdict, openActivity } from "../_test-utils/activity-player";

describe("lesson activities", () => {
  it("chart reader: the span asked about shows its readings, and its change only once it's right", async () => {
    openActivity({ template: "chartReader" });

    await expect.element(page.getByText("390", { exact: true })).toBeVisible();
    await expect.element(page.getByText("414", { exact: true })).toBeVisible();
    await expect.element(page.getByText("+24")).not.toBeInTheDocument();

    await page.getByRole("radio", { name: /24 ppm/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("+24").first()).toBeVisible();
  });
});
