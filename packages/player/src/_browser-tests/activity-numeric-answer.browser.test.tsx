import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  checkActivity,
  expectVerdict,
  openActivity,
  valueInput,
} from "../_test-utils/activity-player";

function numericGroup() {
  return valueInput().element().closest('[data-slot="input-group"]')!;
}

describe("activity numeric answers", () => {
  it("the calculator asks for rounding while accepting the precise answer", async () => {
    openActivity({ content: engineModeFixtures.formulaModel.calculator, template: "formulaModel" });

    await expect
      .element(page.getByText("Round to the nearest whole number.", { exact: true }))
      .toBeVisible();

    await expect
      .element(page.getByText("Round to 0 decimal places.", { exact: true }))
      .not.toBeInTheDocument();

    await valueInput().fill("251.54");
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(valueInput()).toHaveValue("252");
  });

  it("Enter keeps the verdict's border while the answer has focus", async () => {
    openActivity({ content: engineModeFixtures.formulaModel.calculator, template: "formulaModel" });
    await valueInput().fill("252");
    await userEvent.keyboard("{Enter}");
    await expectVerdict("Correct!");

    expect(document.activeElement).toBe(valueInput().element());

    const color = getComputedStyle(document.documentElement).getPropertyValue("--success").trim();

    await expect.poll(() => getComputedStyle(numericGroup()).borderTopColor).toBe(color);
  });
});
