import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { choiceQuestion, openQuestionBlock } from "../_test-utils/question-block";

function openQuestion(select: 2 | "all") {
  return openQuestionBlock({
    question: choiceQuestion({
      options: ["Paris", "Lyon", "Berlin", "Marseille"],
      question: "Which of these cities are in France?",
      select,
    }),
  });
}

describe("a question that takes several answers", () => {
  it("keeps the keyboard on the options after a pick when every right one counts", async () => {
    openQuestion("all");

    const paris = page.getByRole("checkbox", { name: "Paris" });

    await expect.element(paris).toBeVisible();

    paris.element().focus();
    await userEvent.keyboard(" ");

    await expect.element(paris).toBeChecked();
    await expect.element(paris).toHaveFocus();

    await userEvent.tab();

    await expect.element(page.getByRole("checkbox", { name: "Lyon" })).toHaveFocus();
  });

  it("moves the keyboard to the main action once the asked number is picked", async () => {
    openQuestion(2);

    const paris = page.getByRole("checkbox", { name: "Paris" });

    await expect.element(paris).toBeVisible();

    paris.element().focus();
    await userEvent.keyboard(" ");

    await expect.element(paris).toHaveFocus();

    await userEvent.tab();
    await userEvent.keyboard(" ");

    await expect.element(page.getByRole("button", { name: /Check/u })).toHaveFocus();
  });

  it("checks the answer on Enter while a picked option keeps the keyboard", async () => {
    const { answer } = openQuestion("all");

    const paris = page.getByRole("checkbox", { name: "Paris" });

    await expect.element(paris).toBeVisible();

    paris.element().focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{Enter}");

    await expect.element(paris).toBeChecked();
    await expect.poll(() => answer.mock.calls.length).toBe(1);
  });
});
