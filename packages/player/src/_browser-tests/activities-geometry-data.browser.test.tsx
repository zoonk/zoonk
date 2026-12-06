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
} from "../_test-utils/activity-player";

const polls = engineModeFixtures.randomSimulation.sampling;

describe("geometry and data activities", () => {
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
