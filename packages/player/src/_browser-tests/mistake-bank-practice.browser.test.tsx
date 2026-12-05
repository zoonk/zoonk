import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { focusOn, press } from "../_test-utils/activity-player";
import {
  type Actions,
  openPractice,
  practiceFeedback,
  bankQuestion as question,
} from "../_test-utils/mistake-practice";

function bankFeedback() {
  return { ...practiceFeedback(), lessonResult: null };
}

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

/** Explain holds what the bar's verdict leaves out; outside a tutor's aside it opens as a sheet. */
async function openExplain() {
  await verdict().getByRole("button", { name: "Explain" }).click();
  return page.getByRole("dialog", { name: "Explain" });
}

describe("exact standalone bank mistake practice", () => {
  it("keeps the original numeric values and draft after a lost response", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockRejectedValueOnce(new Error("Lost response"))
      .mockResolvedValue({
        ...bankFeedback(),
        correctAnswer: { number: 8 },
        workedSteps: ["40 × 0.2 = 8"],
      });

    openPractice(null, { answer }, question("numeric"));

    await expect.element(page.getByRole("heading", { name: "What is 20% of 40?" })).toBeVisible();
    await expect.element(page.getByRole("textbox")).toHaveFocus();

    await page.getByRole("textbox").fill("8");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("alert")).toBeVisible();
    await expect.element(page.getByRole("textbox")).toHaveValue("8");

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
    expect(answer.mock.calls[0]?.[0]).toStrictEqual(answer.mock.calls[1]?.[0]);

    expect(answer.mock.calls[1]?.[0]).toMatchObject({
      answer: { number: 8 },
      itemId: "original-bank-item",
    });

    const explain = await openExplain();

    await expect.element(explain.getByText("40 × 0.2 = 8")).toBeVisible();
  });

  it("checks a typed bank answer and shows its correct original wording as typed", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...bankFeedback(),
        correctAnswer: { text: "__init__(self, **kwargs**)" },
        fixed: false,
        fixedMistakeIds: [],
        isCorrect: false,
        mistakeStatus: "open",
      });

    openPractice(null, { answer }, question("typed"));

    await expect.element(page.getByRole("textbox")).toHaveFocus();

    await page.getByRole("textbox").fill("Chloroplast");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByText("Right answer: __init__(self, **kwargs**)")).toBeVisible();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: { text: "Chloroplast" },
        itemId: "original-bank-item",
        showing: "mistake:original-mistake:1",
      }),
    );
  });

  it("keeps the bank ordering controls and sends the selected order", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({ ...bankFeedback(), correctAnswer: { order: [1, 0] } });

    openPractice(null, { answer }, question("order"));
    await focusOn(page.getByRole("button", { name: "Second step" }));
    await press("Space");
    const status = page.getByRole("status").filter({ hasText: "Second step" });

    await expect.element(status).toHaveTextContent("Second step is over position 2.");

    await press("ArrowUp");

    await expect.element(status).toHaveTextContent("Second step is over position 1.");

    await press("Space");

    await expect.element(status).toHaveTextContent("Second step dropped at position 1.");
    expect(answer).not.toHaveBeenCalled();

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    const places = page.getByRole("listitem").filter({ hasText: "Right place" });

    await expect.element(places.first()).toHaveTextContent("1Second stepRight place");
    await expect.element(places.last()).toHaveTextContent("2First stepRight place");
    await expect.element(page.getByRole("radio")).not.toBeInTheDocument();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { order: [1, 0] }, itemId: "original-bank-item" }),
    );
  });

  it("checks each pair as it's made and sends the board by itself on the last pair", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({ ...bankFeedback(), correctAnswer: { matches: [0, 1] } });

    openPractice(null, { answer }, question("matchPairs"));
    await page.getByRole("button", { exact: true, name: "Electron" }).click();
    await page.getByRole("button", { exact: true, name: "Negative charge" }).click();
    await page.getByRole("button", { exact: true, name: "Proton" }).click();
    await page.getByRole("button", { exact: true, name: "Positive charge" }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: { matches: [0, 1], misses: [] },
        itemId: "original-bank-item",
      }),
    );
  });

  it("keeps the first card picked after a wrong pair, sends the miss and names it in the result", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...bankFeedback(),
        correctAnswer: { matches: [0, 1] },
        explanation: "Electrons carry the negative charge.",
        isCorrect: false,
      });

    openPractice(null, { answer }, question("matchPairs"));
    const electron = page.getByRole("button", { exact: true, name: "Electron" });
    await electron.click();
    await page.getByRole("button", { exact: true, name: "Positive charge" }).click();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeDisabled();

    await expect
      .element(page.getByText("Electron and Positive charge don't go together.", { exact: true }))
      .toBeInTheDocument();

    await expect.element(electron).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { exact: true, name: "Negative charge" }).click();
    await page.getByRole("button", { exact: true, name: "Proton" }).click();
    await page.getByRole("button", { exact: true, name: "Positive charge" }).click();

    await expect.element(verdict().getByText("Electrons carry the negative charge.")).toBeVisible();

    await expect.element(verdict().getByText("Right answer")).not.toBeInTheDocument();

    const explain = await openExplain();

    await expect
      .element(explain.getByText("Electron → Positive charge", { exact: true }))
      .toBeVisible();

    await explain.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(explain).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { name: "Electron, matched with Negative charge" }))
      .toHaveAttribute("data-state", "missed");

    await expect
      .element(page.getByRole("button", { name: "Proton, matched with Positive charge" }))
      .toHaveAttribute("data-state", "right");

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { matches: [0, 1], misses: [{ left: 0, right: 1 }] } }),
    );
  });
});
