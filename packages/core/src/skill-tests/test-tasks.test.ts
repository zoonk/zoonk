import { solveTestTasks } from "@zoonk/ai/tasks/items/solve-items";
import { describe, expect, it, vi } from "vitest";
import { checkTestTasks } from "./test-tasks";

vi.mock("@zoonk/ai/tasks/items/solve-items", () => ({ solveTestTasks: vi.fn() }));

describe("test-tasks", () => {
  it("keeps only short typed keys that accept an independent unambiguous answer", async () => {
    const typed = {
      acceptedAnswers: ["sodium chloride", "NaCl"],
      context: null,
      difficulty: "easy" as const,
      format: "typed" as const,
      image: null,
      keyPoints: ["Identify the compound"],
      question: "What compound is table salt?",
      sampleAnswer: "sodium chloride",
      visual: null,
    };

    const answer = {
      item: 1,
      positions: null,
      text: "NaCl",
      unique: true,
      value: null,
      work: "A sodium and a chloride ion.",
    };

    vi.mocked(solveTestTasks).mockResolvedValue([
      answer,
      { ...answer, item: 2, text: "salt" },
      { ...answer, item: 3, unique: false },
    ]);

    const kept = await checkTestTasks({
      analytics: {},
      items: [typed, typed, typed, { ...typed, acceptedAnswers: [] }],
      language: "en",
      sources: { source: null, text: null, unreadLaws: [] },
    });

    expect(kept).toStrictEqual([typed]);

    expect(solveTestTasks).toHaveBeenCalledExactlyOnceWith({
      analytics: {},
      officialText: null,
      questions: Array.from({ length: 3 }, () => ({
        context: null,
        format: "typed",
        question: typed.question,
      })),
      unreadLaws: [],
    });
  });

  it("checks the shuffled cards and refuses sequences with fewer than 24 possible orders", async () => {
    const order = {
      difficulty: "easy" as const,
      format: "order" as const,
      question: "Order the times.",
      reason: "Earliest to latest.",
      steps: ["5 am", "7 am", "9 am", "11 am"],
    };

    vi.mocked(solveTestTasks).mockImplementation(async ({ questions }) =>
      questions.map((question, index) => ({
        item: index + 1,
        positions:
          question.format === "order"
            ? order.steps.map((step) => question.steps.indexOf(step) + 1)
            : null,
        text: null,
        unique: true,
        value: null,
        work: "Earlier to later.",
      })),
    );

    const kept = await checkTestTasks({
      analytics: {},
      items: [
        order,
        { ...order, steps: order.steps.slice(0, 3) },
        { ...order, steps: order.steps.toReversed() },
      ],
      language: "en",
      sources: { source: null, text: null, unreadLaws: [] },
    });

    expect(kept).toStrictEqual([order]);
  });
});
