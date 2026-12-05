import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectVerdict,
  openActivity,
  openExplain,
  pressOnSlider,
  valueInput,
} from "../_test-utils/activity-player";

describe("lesson activities", () => {
  it("area model: the total a choice asks for waits for the check", async () => {
    openActivity({ template: "areaModel" });

    await expect.element(page.getByText(/200 \+ 30 \+ 80 \+ 12 = \?/u)).toBeVisible();

    await pressOnSlider("Split across the width", "ArrowLeft", 3);

    await expect.element(page.getByText(/170 \+ 60 \+ 68 \+ 24 = \?/u)).toBeVisible();

    await page.getByRole("radio", { name: /322 m²/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText(/170 \+ 60 \+ 68 \+ 24 = 322/u)).toBeVisible();
  });

  it("balance: one-sided moves tip the scale and equal moves solve it", async () => {
    openActivity({ template: "balance" });

    const takeLeftBag = page.getByRole("button", {
      name: "Take off the left side: One bag of rice",
    });

    const takeRightBag = page.getByRole("button", {
      name: "Take off the right side: One bag of rice",
    });

    await takeLeftBag.click();

    await expect.element(page.getByText("Take the same off both sides.")).toBeVisible();

    await page.getByRole("button", { name: "Undo" }).click();

    await expect.element(page.getByText("Take the same off both sides.")).not.toBeInTheDocument();

    await takeLeftBag.click();
    await takeRightBag.click();
    await takeLeftBag.click();
    await takeRightBag.click();
    await page.getByRole("button", { name: "Take off the left side: 1 kg" }).click();
    await page.getByRole("button", { name: "Take off the right side: 1 kg" }).click();
    await page.getByRole("button", { name: "Split both sides into 2 equal groups" }).click();

    await expect.element(valueInput()).toHaveValue("3");

    await checkActivity();
    await expectVerdict("Correct!");

    const explain = await openExplain();
    const steps = explain.getByRole("list", { name: "Solution steps" });

    await expect.element(steps.getByText("Split into 2 equal groups: x = 3")).toBeVisible();
  });

  it("step solver: a wrong move explains itself and counts as wrong", async () => {
    openActivity({ template: "stepSolver" });
    await page.getByRole("button", { name: "Add the tax" }).click();

    await expect.element(page.getByText("The discount comes first.")).toBeVisible();

    await page.getByRole("button", { name: "Take 25% off" }).click();
    await page.getByRole("button", { name: "$45" }).click();
    await checkActivity();
    await expectVerdict("Not quite");

    await expect.element(page.getByText("Your first pick: Add the tax")).toBeVisible();
  });

  it("chart reader: tapping a span measures it", async () => {
    openActivity({ template: "chartReader" });
    await page.getByRole("button", { name: "2010 to 2020" }).click();

    await expect
      .element(page.getByRole("button", { name: "2010 to 2020" }))
      .toHaveAttribute("aria-pressed", "true");

    await page.getByRole("radio", { name: /24 ppm/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });
});
