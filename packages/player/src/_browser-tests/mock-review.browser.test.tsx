import { type MockReviewEntry } from "@zoonk/core/exams/mocks/mock-view-contract";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { MockReview } from "../../../learn/src/mock/mock-review";
import { render } from "../_test-utils/render";

function entry(overrides: Partial<MockReviewEntry> & { number: number }): MockReviewEntry {
  return {
    area: "Languages",
    citation: null,
    context: `Passage for question ${overrides.number}.`,
    correctAnswer: "The right option",
    explanation: `Why question ${overrides.number} went wrong.`,
    format: "multipleChoice",
    image: null,
    itemId: `item-${overrides.number}`,
    learnerAnswer: "The picked option",
    options: null,
    outcome: "wrong",
    question: `What does question ${overrides.number} ask?`,
    seconds: 30,
    section: 0,
    set: null,
    topic: "Reading",
    total: 10,
    unsure: false,
    visual: null,
    ...overrides,
  };
}

const REVIEW = [
  entry({ number: 4 }),
  entry({ number: 7 }),
  entry({ learnerAnswer: null, number: 9, outcome: "blank" }),
];

const UNSURE_REVIEW = [
  entry({ learnerAnswer: "The right option", number: 1, outcome: "right" }),
  entry({ learnerAnswer: "The right option", number: 2, outcome: "right", unsure: true }),
  entry({ number: 3, unsure: true }),
  entry({ number: 5 }),
];

const row = (number: number) =>
  page.getByRole("button", { name: `What does question ${number} ask?` });

function top(number: number): number {
  return row(number).element().getBoundingClientRect().top;
}

describe("a mock exam's questions to review", () => {
  it("opens on the misses, each with its right answer, and keeps the unsure ones a tab away", async () => {
    render(<MockReview review={UNSURE_REVIEW} sections={[]} trueFalseLabels="trueFalse" />);

    await expect.element(row(3)).toBeVisible();
    await expect.element(row(5)).toBeVisible();
    await expect.element(row(3)).toHaveAccessibleName(/Right answer.*The right option/u);
    await expect.element(row(2)).not.toBeInTheDocument();

    await page.getByRole("tab", { name: "Not sure" }).click();

    await expect.element(row(3)).toBeVisible();
    await expect.element(row(2)).toBeVisible();
    await expect.element(row(5)).not.toBeInTheDocument();
    await expect.element(row(1)).not.toBeInTheDocument();
  });

  it("opens a row in place to its passage, both answers and why, moving no row above it", async () => {
    render(<MockReview review={REVIEW} sections={[]} trueFalseLabels="trueFalse" />);

    await expect.element(row(7)).toBeVisible();

    const before = { first: top(4), pressed: top(7) };

    await row(7).click();

    await expect.element(page.getByText("Passage for question 7.")).toBeVisible();
    await expect.element(page.getByText("Why question 7 went wrong.")).toBeVisible();

    const answers = page.getByRole("group", { name: "Your answer and the right one" });

    await expect.element(answers.getByText("The picked option")).toBeVisible();
    await expect.element(answers.getByText("The right option")).toBeVisible();
    await expect.element(answers.getByText("Your answer", { exact: true })).toBeInTheDocument();
    await expect.element(page.getByText("Why question 4 went wrong.")).not.toBeInTheDocument();

    expect({ first: top(4), pressed: top(7) }).toStrictEqual(before);
  });
});
