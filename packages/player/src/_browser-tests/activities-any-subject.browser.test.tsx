import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectMathVisible,
  openActivity,
  openExplain,
} from "../_test-utils/activity-player";

const { findError } = activityContentFixtures;

describe("any-subject activities", () => {
  it("activities render lesson math in the prompt and the reveal", async () => {
    openActivity({
      content: {
        ...findError,
        fields: {
          ...findError.fields,
          why: String.raw`The $20\%$ off comes from a bigger number.`,
        },
        prompt: String.raw`Which step breaks $100 \times 1.2$?`,
      },
      template: "findError",
    });

    const prompt = page.getByRole("heading", { name: /Which step breaks/u });

    await expectMathVisible(prompt.getByRole("math", { includeHidden: true }));

    await expect.element(prompt).not.toMatchTextContent("$");

    await page.getByRole("radio", { name: /Down 20%/u }).click();
    await checkActivity();
    const explain = await openExplain();
    await expectMathVisible(explain.getByRole("math").last());
  });
});
