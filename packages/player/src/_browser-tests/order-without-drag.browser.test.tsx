import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { focusOn, press } from "../_test-utils/activity-player";
import {
  type Actions,
  bankQuestion,
  openPractice,
  practiceFeedback,
} from "../_test-utils/mistake-practice";

vi.mock("../../../learn/src/_components/sortable-list-drag", () => {
  throw new Error("The drag code didn't load");
});

describe("a question to put in order without the drag code", () => {
  it("puts steps in order by keys or presses when it can't load", async () => {
    const answer = vi.fn<Actions["answer"]>().mockResolvedValue(practiceFeedback());
    openPractice(null, { answer }, bankQuestion("order"));

    const steps = page.getByRole("listitem");
    const plant = page.getByRole("button", { exact: true, name: "Plant" });

    await focusOn(plant);
    await press("Space");
    await press("ArrowUp");
    await press("Space");

    await expect.element(steps.first()).toMatchTextContent("Plant");
    await expect.element(plant).toHaveFocus();

    await plant.click();
    await steps.last().getByRole("button").click();

    await expect.element(steps.last()).toMatchTextContent("Plant");

    await page.getByRole("button", { name: /^Check/u }).click();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { order: [0, 2, 1] }, itemId: "original-bank-item" }),
    );
  });
});
