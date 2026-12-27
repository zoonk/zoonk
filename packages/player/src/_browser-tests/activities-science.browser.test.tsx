import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectCount,
  expectVerdict,
  openActivity,
  openExplain,
} from "../_test-utils/activity-player";
import { moveWithKeyboard } from "../_test-utils/keyboard";

const PHOTOSYNTHESIS = [
  "Chlorophyll absorbs sunlight",
  "Water is split, releasing oxygen",
  "Light energy is stored in ATP and NADPH",
  "The Calvin cycle builds sugar from CO₂",
  "The plant stores sugar as starch",
];

function stepText(button: Element): string {
  const words = button.cloneNode(true);

  if (!(words instanceof Element)) {
    return "";
  }

  for (const hidden of words.querySelectorAll("[aria-hidden='true']")) {
    hidden.remove();
  }

  return words.textContent.trim();
}

function stepOrder(): string[] {
  return page
    .getByRole("list", { name: "Steps, in your order" })
    .getByRole("button")
    .elements()
    .map((button) => stepText(button));
}

async function moveStep({ from, step, to }: { from: number; step: string; to: number }) {
  await moveWithKeyboard({ from, item: step, to });

  await expect.poll(() => stepOrder()[to - 1]).toBe(step);
}

async function sortSteps(expected: readonly string[]) {
  await expectCount(
    page.getByRole("list", { name: "Steps, in your order" }).getByRole("button"),
    PHOTOSYNTHESIS.length,
  );

  for (const [index, step] of expected.entries()) {
    const current = stepOrder().indexOf(step);

    if (current !== index) {
      // oxlint-disable-next-line no-await-in-loop -- Each move depends on the order the last one left.
      await moveStep({ from: current + 1, step, to: index + 1 });
    }
  }
}

describe("science activities", () => {
  it("process order: sorting the steps with the keyboard is right", async () => {
    openActivity({ template: "processOrder" });
    await sortSteps(PHOTOSYNTHESIS);
    await checkActivity();
    await expectVerdict("Correct!");
    const explain = await openExplain();

    await expect
      .element(explain.getByText("The Calvin cycle runs on the ATP and NADPH that light made."))
      .toBeVisible();
  });
});

describe("science activities with a keyboard only", () => {});
