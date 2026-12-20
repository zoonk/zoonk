import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { describe, expect, it } from "vitest";
import {
  temperatureGuess,
  temperatureSpec,
  writtenTemperatureLesson,
  writtenTypedAnswer,
} from "./_test-utils/written-lessons";
import { checkScreenText, checkWrittenLesson } from "./lesson-code-checks";

const options = [
  { isCorrect: true, picture: null, reason: "Start below zero. −3 + 8 = 5.", text: "−3 + 8 = 5" },
  {
    isCorrect: false,
    picture: null,
    reason: "You wrote 3 + 8 = 5, but 3 + 8 = 11.",
    text: "3 + 8 = 5",
  },
];

function problems(screen: WrittenScreen) {
  return checkScreenText({ language: "en", level: "beginner", numberLocale: "en", screen });
}

const activity = (text: string) =>
  problems({
    content: JSON.stringify({
      check: {
        kind: "choice",
        options: [
          { id: "sum", isCorrect: true, reason: "The parts add up to 11.", text: "3 + 8 = 11" },
          {
            id: "difference",
            isCorrect: false,
            reason: "You wrote 3 + 8 = 5, but 3 + 8 = 11.",
            text,
          },
        ],
        question: "Which equation is right?",
      },
      fields: { bar: { parts: [3, 8], total: 11 }, model: "bar" },
      prompt: "Split the bar.",
    }),
    kind: "activity",
    template: "areaModel",
  });

describe("arithmetic in a lesson", () => {
  it("keeps a claim the answer corrects, a distractor and its correction", () => {
    const lesson = writtenTemperatureLesson();
    const check = lesson.screens[6];

    if (check?.kind !== "check") {
      throw new Error("Expected a choice check.");
    }

    lesson.screens[6] = {
      ...check,
      options,
      question: "A friend says −3 + 8 = 11. Which equation is right?",
    };

    const result = checkWrittenLesson({
      language: "en",
      lesson,
      level: "beginner",
      spec: temperatureSpec(),
    });

    expect(result.problems).toStrictEqual([]);

    const context = "Ana writes −3 + 8 = 11.";
    const question = "What went wrong?";

    expect(problems({ ...check, context, options, question })).toStrictEqual([]);

    expect(
      problems({ ...check, context: "Ana writes 3 + 8 = 5.", options, question }),
    ).toHaveLength(1);

    expect(
      problems({
        ...writtenTypedAnswer(),
        acceptedAnswers: ["5"],
        context,
        keyPoints: ["The sum is 5"],
        question: "What is the correct sum?",
        sampleAnswer: "−3 + 8 = 5.",
      }),
    ).toStrictEqual([]);
  });

  it("checks each assertion even on a screen with a deliberate mistake", () => {
    const guess = {
      ...temperatureGuess(),
      options,
      question: "Is −3 + 8 = 11?",
      reveal: "No, -3+8 = 5.",
    };

    expect(problems(guess)).toStrictEqual([]);
    expect(problems({ ...guess, question: "Given 2 + 2 = 5, what comes next?" })).toHaveLength(1);

    expect(
      problems({
        ...guess,
        options: options.map((option) => ({ ...option, isCorrect: !option.isCorrect })),
      }),
    ).toHaveLength(1);

    expect(problems({ ...guess, reveal: "No, −3 + 8 = 5. Then 5 + 1 = 7." })).toHaveLength(1);
  });

  it("checks the correction and every other calculation in mistake feedback", () => {
    const math = writtenTemperatureLesson().screens[3];

    if (math?.kind !== "mathCheck") {
      throw new Error("Expected a math check.");
    }

    const [mistake] = math.math.commonMistakes;

    const feedback = (reason: string) =>
      problems({ ...math, math: { ...math.math, commonMistakes: [{ ...mistake!, reason }] } });

    expect(feedback("You wrote 0.2 × 0.3 = 0.6, but 0.2 × 0.3 = 0.06.")).toStrictEqual([]);
    expect(feedback("You wrote 3 + 8 = 5, but 3 + 8 = 11. Then 8 − 3 = 4.")).toHaveLength(1);

    expect(feedback("You wrote 3 + 8 = 5. 3 + 8 = 11. 5 + 1 = 7.")).toStrictEqual([
      expect.stringContaining("5 + 1 = 7"),
    ]);

    expect(feedback("3 + 8 = 5, while 4 + 7 = 11.")).toHaveLength(1);
    expect(feedback("3 + 8 = 11, so 3 + 8 = 5.")).toHaveLength(1);
  });

  it("blocks false arithmetic in the summary", () => {
    const lesson = writtenTemperatureLesson();
    lesson.summary.ideas[0]!.text = "Some say −3 + 8 = 11, but −3 + 8 = 5.";

    const result = checkWrittenLesson({
      language: "en",
      lesson,
      level: "beginner",
      spec: temperatureSpec(),
    });

    expect(result.problems).toContainEqual(
      expect.objectContaining({ code: "arithmetic", screen: null }),
    );
  });

  it("accepts a numeric activity that asks for the correction and still checks its explanation", () => {
    const screen = writtenTemperatureLesson().screens[5];

    if (screen?.kind !== "activity") {
      throw new Error("Expected a number line.");
    }

    const content: { check: object } = JSON.parse(screen.content);

    const check = {
      ...content.check,
      question: "Ana got −3 + 8 = 11. Where does the dot really land?",
    };

    const activityScreen = (explanation: string) => ({
      ...screen,
      content: JSON.stringify({ ...content, check: { ...check, explanation } }),
    });

    expect(problems(activityScreen("−3 + 8 = 5."))).toStrictEqual([]);

    expect(problems(activityScreen("−3 + 8 = 6."))).toContainEqual(
      expect.stringContaining("-3 + 8 = 6"),
    );
  });

  it("keeps activity distractors subject to other text checks", () => {
    expect(activity("3 + 8 = 5")).toStrictEqual([]);
    expect(activity("3 + 8 = 5 [insert value]")).toHaveLength(1);
  });
});
