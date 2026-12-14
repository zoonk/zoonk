import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  checkActivity,
  expectVerdict,
  openActivity,
  openActivityToResume,
  pressOnSlider,
} from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";

const NARROW = { height: 812, width: 320 };
const { breakEven } = engineModeFixtures.lineCrossing;
const supplyDemand = activityContentFixtures.lineCrossing;

const flatCostDown = {
  ...breakEven,
  fields: {
    ...breakEven.fields,
    lines: [
      { id: "cost", intercept: 1000, label: "Cost", slope: 0 },
      { id: "revenue", intercept: 0, label: "Revenue", slope: 15 },
    ],
    shift: { amount: 900, direction: "down" as const, line: "cost" },
  },
};

function boxCenter(box: DOMRect) {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function crossingDot(): SVGCircleElement {
  const dot = document.querySelector<SVGCircleElement>("figure svg circle.fill-foreground");

  if (!dot) {
    throw new Error("No crossing drawn");
  }

  return dot;
}

describe("line crossing chart", () => {
  it("keeps the correction when a hidden chart returns", async () => {
    openActivity({ template: "lineCrossing" });
    await pressOnSlider("Move the line Supply", "ArrowRight", 1);
    await checkActivity();
    await expectVerdict("Not quite");

    const correction = page.getByText("What happened", { exact: true });

    await expect.element(correction).toBeVisible();

    const plot = page.getByRole("figure").element();
    plot.style.display = "none";

    await new Promise<number>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });

    plot.style.display = "";

    await expect.element(correction).toBeVisible();
  });

  it("labels the break-even guides as the learner moves the cost line", async () => {
    await atViewport(NARROW, async () => {
      openActivity({ content: breakEven, template: "lineCrossing" });

      await expect.element(page.getByText("3,000", { exact: true })).toBeVisible();

      await pressOnSlider("Move the line Cost", "ArrowUp", 4);

      await expect.element(page.getByText("3,750", { exact: true })).toBeVisible();
      await expect.element(page.getByText("250", { exact: true })).toBeVisible();
    });
  });

  it("draws the new crossing over a handle resting on it, and a drag there still moves the handle", async () => {
    await atViewport(NARROW, async () => {
      openActivity({ content: flatCostDown, template: "lineCrossing" });
      const revenue = page.getByRole("slider", { name: "Move the line Revenue" });

      await expect.element(revenue).toBeVisible();

      const start = boxCenter(revenue.element().getBoundingClientRect());

      await pressOnSlider("Move the line Revenue", "ArrowUp", 1);
      const next = boxCenter(revenue.element().getBoundingClientRect());

      await pressOnSlider("Move the line Revenue", "ArrowDown", 1);
      await pressOnSlider("Move the line Cost", "ArrowUp", 5);
      const handle = revenue.element().getBoundingClientRect();
      const dot = boxCenter(crossingDot().getBoundingClientRect());
      const body = document.body.getBoundingClientRect();

      expect(Math.hypot(dot.x - boxCenter(handle).x, dot.y - boxCenter(handle).y)).toBeLessThan(
        handle.width / 4,
      );

      expect(revenue.element().compareDocumentPosition(crossingDot())).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );

      await userEvent.dragAndDrop(revenue, page.elementLocator(document.body), {
        force: true,
        sourcePosition: { x: dot.x - handle.left, y: dot.y - handle.top },
        steps: 6,
        targetPosition: {
          x: dot.x + (next.x - start.x) * 3 - body.left,
          y: dot.y + (next.y - start.y) * 3 - body.top,
        },
      });

      await expect.element(revenue).not.toHaveAttribute("aria-valuenow", "0");
    });
  });

  it("rebuilds a saved move the way it was answered when the learner comes back later", async () => {
    const { reopenSaved } = openActivityToResume(supplyDemand);
    await pressOnSlider("Move the line Supply", "ArrowLeft", 1);
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect
      .element(page.getByRole("slider", { name: "Move the line Supply" }))
      .toHaveAttribute("aria-valuenow", "-2");

    await expect.element(page.getByText("People didn't want more eggs.")).not.toBeInTheDocument();
  });
});
