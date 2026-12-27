import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { expectVerdict, focusOn, openActivity, press } from "../_test-utils/activity-player";

const PHOTOSYNTHESIS = [
  "Chlorophyll absorbs sunlight",
  "Water is split, releasing oxygen",
  "Light energy is stored in ATP and NADPH",
  "The Calvin cycle builds sugar from CO₂",
  "The plant stores sugar as starch",
];

function waitingStep(text: string) {
  return page.getByRole("button", { name: text });
}

describe("science activities", () => {
  it("process order: a step too early says what comes first, and the keyboard finishes it", async () => {
    openActivity({ template: "processOrder" });
    await focusOn(waitingStep("The Calvin cycle builds sugar from CO₂"));
    await press("Enter");

    await expect.element(page.getByText("Something comes first")).toBeVisible();

    await expect
      .element(page.getByText("The Calvin cycle runs on the ATP and NADPH that light made."))
      .toBeVisible();

    // The last step has nothing left to choose, so it takes its place by itself.
    for (const step of PHOTOSYNTHESIS.slice(0, -1)) {
      // oxlint-disable-next-line no-await-in-loop -- Each step is there to tap once the one before it is placed.
      await focusOn(waitingStep(step));
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await press("Enter");
    }

    await expectVerdict("Correct!");
  });
});
