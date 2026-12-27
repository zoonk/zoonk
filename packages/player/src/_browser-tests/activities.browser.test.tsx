import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { checkActivity, expectVerdict, openActivity } from "../_test-utils/activity-player";

describe("lesson activities", () => {
  it("chart reader: a span's change waits for the check", async () => {
    openActivity({ template: "chartReader" });
    const span = page.getByRole("button", { name: /2010 to 2020/u });
    await span.click();

    await expect.element(span).toHaveAttribute("aria-pressed", "true");
    await expect.element(page.getByText("+24")).not.toBeInTheDocument();

    await page.getByRole("radio", { name: /24 ppm/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("+24").first()).toBeVisible();
  });
});
