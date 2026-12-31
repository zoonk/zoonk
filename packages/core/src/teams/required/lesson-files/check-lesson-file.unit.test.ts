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
      { covers: ["feet"], title: { en: "Before you climb" } },
      { covers: ["reach"], title: { en: "At the top" } },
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

function lesson(place: string, covers: string) {
  const explain = (part: string) => ({
    content: { text: `At the ${place}, the ${part} comes first, since it holds you.`, title: part },
    covers: [covers],
    idea: 0,
    kind: "explanation",
  });

  return {
    ideas: [{ label: `At the ${place}`, text: `What moves at the ${place} gets fixed first.` }],
    screens: [
      { content: { text: `Ana climbs at the ${place}.`, variant: "text" }, kind: "hook" },
      explain("ladder"),
      check(`${place} door`, covers, 0),
      explain("floor"),
      check(`${place} wall`, covers, 1),
      { kind: "summary" },
    ],
  };
}

function course() {
  return {
    card: "ladders",
    language: "en",
    lessons: [
      { lesson: 1, ...lesson("shop", "feet") },
      { lesson: 2, ...lesson("yard", "reach") },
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

function screenOf(file: Course, index: number, at = 0) {
  const screen = file.lessons[at]?.screens[index];

  if (!screen) {
    throw new Error("Expected a screen");
  }

  return screen;
}

/** What's wrong when the first lesson is a drawn one that says the ladder's rule at `at`. */
function problemsWhenDrawn(at: string): string {
  return problemsOf((file) =>
    Object.assign(file, {
      lessons: [
        { covers: { [at]: ["feet"] }, drawn: { parts: null, program: "x", words: {} }, lesson: 1 },
        file.lessons[1],
      ],
    }),
  );
}

describe(checkLessonFile, () => {
  it("finds nothing to fix in a course that teaches and asks all of it", () => {
    expect(problemsOf(() => null)).toBe("");
  });

  it.each<[string, (file: Course) => unknown, string]>([
    ["a lesson left out", (file) => file.lessons.pop(), "lesson 2 is missing"],
    [
      "a line of the law that only a question names",
      (file) => {
        Object.assign(screenOf(file, 1), { covers: undefined });
        Object.assign(screenOf(file, 3), { covers: undefined });
      },
      'lesson 1: no screen teaches "feet"',
    ],
    ["too short a lesson", (file) => file.lessons[0]?.screens.splice(3, 1), "5 screens"],
    [
      "a right answer that's always first",
      (file) => Object.assign(screenOf(file, 4), check("shop wall", "feet", 0)),
      "always the first one",
    ],
    [
      "one question asked twice",
      (file) => Object.assign(screenOf(file, 2), check("yard door", "feet", 0)),
      "the same question twice",
    ],
    [
      "the same words in two lessons",
      (file) => Object.assign(screenOf(file, 1), { content: screenOf(file, 1, 1).content }),
      "the same words in both",
    ],
    [
      "a promise about the law",
      (file) =>
        Object.assign(screenOf(file, 1), { content: { text: "Now your shop meets the law." } }),
      '"meets the law" promises',
    ],
    [
      "a screen our AI would check",
      (file) =>
        Object.assign(screenOf(file, 4), {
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

  it("counts what a drawn lesson shows as taught, and never what it only has them try", () => {
    expect(problemsWhenDrawn("cases.0")).toBe("");
    expect(problemsWhenDrawn("practice.0")).toContain('lesson 1: no screen teaches "feet"');
  });
});
