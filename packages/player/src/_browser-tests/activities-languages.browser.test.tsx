import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { checkActivity, expectVerdict, openActivity } from "../_test-utils/activity-player";

async function pickEnding(ending: string) {
  await page.getByRole("button", { exact: true, name: ending }).click();
}

describe("language activities", () => {
  it("pattern table: each blank takes its ending", async () => {
    openActivity({ template: "patternTable" });

    await expect.element(page.getByText("Which ending does vosotros take?")).toBeVisible();

    await pickEnding("-éis");

    await expect.element(page.getByText("Which ending does ellos, ustedes take?")).toBeVisible();

    await pickEnding("-en");
    await checkActivity();
    await expectVerdict("Correct!");
  });
});
