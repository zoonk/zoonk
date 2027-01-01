import { describe, expect, it } from "vitest";
import { type Requirement } from "../../../requirements/requirement-contract";
import { findRequirement } from "../../../requirements/requirements";
import { checkLessonFile } from "./check-lesson-file";
import { type LessonFile, lessonFileSchema } from "./lesson-file";

function ladderCard(): Requirement {
  const card = findRequirement("gb-fire");

  if (!card) {
    throw new Error("Expected a card to change");
  }

  const from = card.asks.flatMap((ask) => ask.from).slice(0, 1);
  const line = (id: string) => ({ by: "lesson" as const, from, id, words: { en: id } });

  return {
    ...card,
    asks: [line("feet"), line("reach")],
    id: "ladders",
    languages: ["en"],
    lessons: [
      { covers: ["feet"], picture: "ladder", title: { en: "Before you climb" } },
      { covers: ["reach"], picture: "hard hat", title: { en: "At the top" } },
    ],
  };
}

function check(about: string, covers: string, rightAt: number) {
  const right = { isCorrect: true, reason: `It holds, says ${about}.`, text: `Fix it: ${about}` };

  const wrong = {
    isCorrect: false,
    reason: `It still moves, says ${about}.`,
    text: `Climb anyway and be quick: ${about}`,
  };

  return {
    content: {
      options: rightAt === 0 ? [right, wrong] : [wrong, right],
      question: `The ladder moves at the ${about}. What now?`,
    },
    covers: [covers],
    kind: "check",
  };
}

function lesson(at: string, covers: string) {
  return {
    covers: { [at]: [covers] },
    drawn: { parts: null, program: "x", words: { text: "What moves gets fixed first." } },
  };
}

function course() {
  return {
    card: "ladders",
    language: "en",
    lessons: [
      { lesson: 1, ...lesson("cases.0", "feet") },
      { lesson: 2, ...lesson("first.0", "reach") },
    ],
    questions: {
      screens: Array.from({ length: 10 }, (_, index) =>
        check(`stop ${String(index)}`, index % 2 === 0 ? "feet" : "reach", index % 2),
      ),
    },
  };
}

type Course = ReturnType<typeof course>;

function problemsOf(change: (file: Course) => unknown): string {
  const file = course();
  change(file);
  const parsed: LessonFile = lessonFileSchema.parse(file);
  return checkLessonFile(parsed, ladderCard()).join("\n");
}

function question(file: Course, index: number) {
  const screen = file.questions.screens[index];

  if (!screen) {
    throw new Error("Expected a question");
  }

  return screen;
}

describe(checkLessonFile, () => {
  it("finds nothing to fix in a course that teaches and asks all of it", () => {
    expect(problemsOf(() => null)).toBe("");
  });

  it.each<[string, (file: Course) => unknown, string]>([
    ["a lesson left out", (file) => file.lessons.pop(), "lesson 2 is missing"],
    [
      "a line of the law a lesson only has them try",
      (file) => Object.assign(file.lessons[0] ?? {}, lesson("practice.0", "feet")),
      'lesson 1: no screen teaches "feet"',
    ],
    [
      "a right answer that's always first",
      (file) =>
        Object.assign(file.questions, {
          screens: file.questions.screens.map((_, index) =>
            check(`stop ${String(index)}`, index % 2 === 0 ? "feet" : "reach", 0),
          ),
        }),
      "always the first one",
    ],
    [
      "one question asked twice",
      (file) => Object.assign(question(file, 2), check("stop 4", "feet", 0)),
      "the same question twice",
    ],
    [
      "a promise about the law",
      (file) =>
        Object.assign(file.lessons[0]?.drawn.words ?? {}, { text: "Now your shop meets the law." }),
      '"meets the law" promises',
    ],
    [
      "a question our AI would check",
      (file) =>
        Object.assign(question(file, 4), {
          content: { acceptedAnswers: ["feet"], explanation: "Feet.", question: "What's first?" },
          kind: "typedAnswer",
        }),
      "our AI would check each typedAnswer",
    ],
    ["nine last questions", (file) => file.questions.screens.pop(), "the end is 10 checks"],
    ["a language of another place", (file) => Object.assign(file, { language: "pt" }), "language:"],
  ])("refuses %s", (_, change, problem) => {
    expect(problemsOf(change)).toContain(problem);
  });

  it("takes no lesson in screens, as they were before drawings", () => {
    const { questions, ...file } = course();
    const old = { ...file, lessons: [{ lesson: 1, ...questions }], questions };

    expect(lessonFileSchema.safeParse(old).success).toBe(false);
  });
});
