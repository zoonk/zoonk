import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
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
  it("formula model: moving the rate produces the value to check", async () => {
    openActivity({ template: "formulaModel" });
    await pressOnSlider("Rate per year", "ArrowRight", 4);

    await expect.element(valueInput()).toHaveValue("3,869.68");

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("number line: dragging the dot answers where the change lands", async () => {
    openActivity({ template: "numberLine" });
    await pressOnSlider("Your answer on the number line", "ArrowRight", 8);

    await expect.element(valueInput()).toHaveValue("5");

    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText(/3 \+ 3 \+ 5 = 5/u)).toBeVisible();
  });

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

  it("random simulation by chance: the runs start after the guess is checked", async () => {
    openActivity({ template: "randomSimulation" });

    await expect
      .element(page.getByText("Pick your guess, then check it to run the simulation."))
      .toBeVisible();

    await page.getByRole("radio", { name: /About 25% of the time/u }).click();

    const hitLabel = page.getByText(activityContentFixtures.randomSimulation.fields.hitLabel, {
      exact: true,
    });

    const label = hitLabel.element();
    const card = label.closest("figure")!;
    const top = label.getBoundingClientRect().top - card.getBoundingClientRect().top;
    await checkActivity();
    await expectVerdict("Correct!");

    expect(label.getBoundingClientRect().top - card.getBoundingClientRect().top).toBeCloseTo(
      top,
      0,
    );

    await expect.element(page.getByText(/The exact chance is 25%/u)).toBeVisible();

    await page.getByRole("button", { name: "Run again" }).click();

    await expect.element(page.getByText(/The exact chance is 25%/u)).toBeVisible();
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
