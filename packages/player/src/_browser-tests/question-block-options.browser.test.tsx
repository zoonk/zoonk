import {
  type StudyAnswerOutcome,
  type StudyQuestionAnswer,
} from "@zoonk/learn/session/session-types";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  choiceQuestion,
  openQuestionBlock,
  statementQuestion,
} from "../_test-utils/question-block";

function missed(
  correctAnswer: StudyQuestionAnswer,
  workedSteps: string[] = [],
): StudyAnswerOutcome {
  return {
    feedback: {
      blank: false,
      correctAnswer,
      explanation: null,
      hyperdrive: { level: 0, streak: 0 },
      isCorrect: false,
      mistakeFixed: false,
      reinforcementLessons: null,
      savedToNotebook: true,
      transcript: null,
      trap: null,
      workedSteps,
    },
    status: "answered",
  };
}

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

describe("a session question after its check", () => {
  it("closes Explain beside the question with Escape and stays on the question", async () => {
    openQuestionBlock({
      onAnswer: () =>
        Promise.resolve(
          missed({ selectedIndex: 0 }, [
            "The government sits in Paris.",
            "Lyon is the third city.",
          ]),
        ),
      question: choiceQuestion({
        options: ["Paris", "Lyon", "Berlin", "Marseille"],
        question: "Which city is the capital of France?",
      }),
    });

    const left = vi.fn((event: Event) => event.preventDefault());

    page
      .getByRole("link", { name: /^Leave/u })
      .element()
      .addEventListener("click", left);

    await page.getByRole("radio", { name: "Lyon" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    const row = verdict().getByRole("button", { name: "Explain" });
    await row.click();

    const panel = page.getByRole("region", { name: "Explain" });

    await expect.element(panel.getByText("The government sits in Paris.")).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(panel).not.toBeInTheDocument();
    await expect.element(row).toHaveFocus();
    expect(left).not.toHaveBeenCalled();
  });

  it("lets a learner leave a choice blank when a wrong answer costs a point", async () => {
    const { answer } = openQuestionBlock({
      block: { netScored: true },
      question: choiceQuestion({
        options: ["Paris", "Lyon", "Berlin", "Marseille"],
        question: "Which city is the capital of France?",
      }),
    });

    await page.getByRole("button", { name: "Leave blank" }).click();

    expect(answer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ answer: { dontKnow: true } }),
    );
  });

  it("uses the number keys for True, False and Leave blank in that order", async () => {
    openQuestionBlock({
      block: { netScored: true },
      onAnswer: () => Promise.resolve(missed({ isTrue: false })),
      question: statementQuestion("Lyon is the capital of France."),
    });

    const selected = page.getByRole("radio", { checked: true });

    await userEvent.keyboard("2");

    await expect.element(selected).toHaveAccessibleName("False");

    await userEvent.keyboard("3");

    await expect.element(selected).toHaveAccessibleName("Leave blank");

    await userEvent.keyboard("1");

    await expect.element(selected).toHaveAccessibleName("True");

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();

    const rows = page.getByRole("radio").elements();

    expect(rows.map((row) => row.dataset.result)).toStrictEqual(["wrong", "right", undefined]);
  });
});
