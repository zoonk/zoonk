import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  type Actions,
  practiceFeedback as feedback,
  openPractice,
  practiceEntries,
} from "../_test-utils/mistake-practice";
import { practiceStep } from "../_test-utils/practice-steps";
import { teachingStep } from "../preview/preview-steps";

const plants = practiceStep("plants", { missed: ["case:basil"] });

function button(name: string | RegExp) {
  return page.getByRole("button", { name });
}

function pageBars() {
  return document.querySelectorAll("[data-slot=bottom-bar]").length;
}

describe("a guided practice in the mistakes notebook", () => {
  it("asks only the missed turn, keeps it when saving fails, and goes straight on to the next mistake", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockRejectedValueOnce(new Error("Network lost"))
      .mockResolvedValue(feedback());

    const next = practiceEntries(teachingStep("typedAnswer")).map((entry) => ({
      ...entry,
      mistakeId: "next-mistake",
    }));

    openPractice(plants, { answer }, undefined, undefined, {
      practice: [...practiceEntries(plants), ...next],
    });

    await button("Wait").click();

    await expect.element(button("Wait")).toBeDisabled();

    await button("Water it").click();

    expect(pageBars()).toBe(1);

    await button(/^Continue/u).click();

    await expect.element(page.getByRole("alert")).toHaveTextContent("Not saved yet Try again");
    expect(answer).toHaveBeenCalledOnce();

    await userEvent.click(button("Try again"));

    await expect.element(page.getByRole("textbox")).toBeVisible();

    expect(answer).toHaveBeenLastCalledWith(
      expect.objectContaining({
        answer: {
          answer: {
            kind: "turns",
            turns: [{ id: "case:basil", presses: ["wait", "water"], shown: false }],
          },
          kind: "activity",
        },
        mistakeId: "original-mistake",
        stepId: plants.id,
      }),
    );

    expect(answer.mock.calls[1]?.[0].attemptId).toBe(answer.mock.calls[0]?.[0].attemptId);
  });
});
