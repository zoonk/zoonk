import {
  type StudyAnswerOutcome,
  type StudyQuestionAnswer,
} from "@zoonk/learn/session/session-types";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectCount } from "../_test-utils/activity-player";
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
      pauseSuggested: false,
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

function result(name: string) {
  return page.getByRole("radio", { name }).element().dataset.result;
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

  it("keeps every option of a choice question, as a lesson does", async () => {
    openQuestionBlock({
      onAnswer: () => Promise.resolve(missed({ selectedIndex: 0 })),
      question: choiceQuestion({
        options: ["Paris", "Lyon", "Berlin", "Marseille"],
        question: "Which city is the capital of France?",
      }),
    });

    await page.getByRole("radio", { name: "Lyon" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();

    await expectCount(page.getByRole("radio"), 4);

    expect(["Paris", "Lyon", "Berlin", "Marseille"].map((name) => result(name))).toStrictEqual([
      "right",
      "wrong",
      undefined,
      undefined,
    ]);
  });

  it("keeps False, Leave blank and True on a statement that can be left blank", async () => {
    openQuestionBlock({
      block: { netScored: true },
      onAnswer: () => Promise.resolve(missed({ isTrue: false })),
      question: statementQuestion("Lyon is the capital of France."),
    });

    await page.getByRole("radio", { name: "True" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();

    expect(["False", "Leave blank", "True"].map((name) => result(name))).toStrictEqual([
      "right",
      undefined,
      "wrong",
    ]);
  });
});
