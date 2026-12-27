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

/** The room the sum's total takes, which "?" holds for the number from the start. */
function areaTotalWidth(): number {
  return (
    document
      .querySelector("[data-slot=activity-readout]")
      ?.lastElementChild?.getBoundingClientRect().width ?? 0
  );
}

/** The sum under an area model, piece by piece, as the learner reads it. */
function areaSum(): string {
  const readout = document.querySelector("[data-slot=activity-readout]");

  return [...(readout?.children ?? [])]
    .map((piece) => piece.textContent)
    .filter(Boolean)
    .join(" ");
}

describe("lesson activities", () => {
  it("area model: the total a choice asks for waits for the check", async () => {
    openActivity({ template: "areaModel" });

    await expect.poll(areaSum).toBe("200 + 30 + 80 + 12 = ?");

    await pressOnSlider("Split across the width", "ArrowLeft", 3);

    await expect.poll(areaSum).toBe("170 + 60 + 68 + 24 = ?");

    const room = areaTotalWidth();

    await page.getByRole("radio", { name: /322 m²/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.poll(areaSum).toMatch(/^170 \+ 60 \+ 68 \+ 24 = 322\b/u);
    expect(areaTotalWidth()).toBe(room);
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
