import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  dragBy,
  expectVerdict,
  focusOn,
  openActivity,
  openExplain,
  press,
  pressOnSlider,
  valueInput,
} from "../_test-utils/activity-player";

const polls = engineModeFixtures.randomSimulation.sampling;

describe("geometry and data activities", () => {
  it("geometry board: the angles are worked out from the parts", async () => {
    openActivity({ template: "geometryBoard" });

    await expect
      .element(page.getByRole("slider", { name: "Corner C" }))
      .toHaveAttribute("aria-valuetext", expect.stringMatching(/Angles: 72°, 45°, 63°\.$/u));

    await valueInput().fill("180");

    const degree = page.getByText("°", { exact: true });
    const input = valueInput().element();
    const group = input.closest('[data-slot="input-group"]')!;

    await expect.element(valueInput()).toHaveAccessibleDescription("°");

    expect(degree.element().getBoundingClientRect().left).toBeLessThan(
      group.getBoundingClientRect().left + group.getBoundingClientRect().width / 2,
    );

    await checkActivity();
    await expectVerdict("Correct!");
    const explain = await openExplain();

    await expect.element(explain.getByText("The angles always add to 180°.")).toBeVisible();
  });

  it("unit circle: turning to the check's angle answers it", async () => {
    openActivity({ template: "unitCircle" });
    await pressOnSlider("Point on the circle", "ArrowRight", 6);

    await expect.element(valueInput()).toHaveValue("0.5");

    await checkActivity();
    await expectVerdict("Correct!");

    await expect
      .element(page.getByRole("figure"))
      .toMatchTextContent("The question asks about 30°, where sin = 0.5.");
  });

  it("distribution explorer: covering the target gives its share", async () => {
    openActivity({ template: "distributionExplorer" });
    await pressOnSlider("Lower handle", "ArrowLeft", 4);
    await pressOnSlider("Upper handle", "ArrowRight", 4);

    await expect.element(valueInput()).toHaveValue("95.45");

    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("70 to 130: 95.45%")).not.toBeInTheDocument();
  });

  it("random simulation by sampling: bigger samples bunch up", async () => {
    openActivity({ content: polls, template: "randomSimulation" });

    await expect.element(page.getByText("200 samples of 400", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Example numbers, not real data")).toBeVisible();

    await page.getByRole("radio", { name: /Half as big/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    const explain = await openExplain();

    await expect
      .element(explain.getByText("From 100 to 400, the margin shrinks to 50% of its size."))
      .toBeVisible();
  });
});

describe("geometry and data activities with a keyboard or a pointer", () => {
  it("geometry board: arrow keys and dragging move a corner", async () => {
    openActivity({ template: "geometryBoard" });
    const corner = page.getByRole("slider", { name: "Corner C" });

    await focusOn(corner);
    await press("ArrowUp");

    await expect
      .element(corner)
      .toHaveAttribute(
        "aria-valuetext",
        expect.stringMatching(/^At 1, 4\. Angles: 76°, 53°, 51°\.$/u),
      );

    await page.getByRole("button", { name: "Back to the start" }).click();

    await expect
      .element(corner)
      .toHaveAttribute("aria-valuetext", expect.stringMatching(/^At 1, 3\./u));

    await dragBy(corner, { x: 60, y: -60 });

    await expect
      .element(corner)
      .not.toHaveAttribute("aria-valuetext", expect.stringMatching(/^At 1, 3\./u));
  });
});
