import { scoreCheckShare } from "@/lib/score";
import { type OptionalCountry, type Task } from "@/lib/types";
import { type LessonBriefParams, briefLesson } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";
import { listLessonTools } from "@zoonk/core/library/tool-lessons/lesson-tools";
import { type LessonBriefExpected } from "./brief-case";
import { TEST_CASES } from "./test-cases";

type LessonBriefOutput = Awaited<ReturnType<typeof briefLesson>>["data"];

function hasRightCount(count: number, expected: LessonBriefExpected["lessons"]): boolean {
  if (expected === undefined) {
    return true;
  }

  return typeof expected === "number" ? count === expected : count >= expected.atLeast;
}

function says(text: string, words: string): boolean {
  return text.toLowerCase().includes(words.toLowerCase());
}

export const lessonBriefTask: Task<
  OptionalCountry<Omit<LessonBriefParams, "analytics" | "libraryInput" | "tools">>,
  LessonBriefOutput,
  LessonBriefExpected
> = {
  description:
    "Decide a lesson's one idea, what's true about it, and whether a drawing or which tool teaches it",
  generate: (input) =>
    briefLesson({
      ...input,
      country: input.country ?? null,
      libraryInput: true,
      tools: listLessonTools(),
    }),
  id: "lesson-brief",
  name: "Lesson brief",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The models that draw the lesson and write its words read it",
    reason: "Everything the lesson teaches starts from its facts",
    waits: "A learner may be waiting for the lesson",
  },
  score: ({ output, testCase: { expected, userInput } }) => {
    const { lessons, made } = JSON.parse(output) as LessonBriefOutput;
    const facts = lessons.flatMap((lesson) => lesson.facts).join("\n");
    const isAgain = Boolean(userInput.deepening ?? userInput.secondTake);

    return scoreCheckShare([
      { label: `made is ${made}`, passed: made === expected?.made },
      {
        label: `${String(lessons.length)} lessons`,
        passed: hasRightCount(lessons.length, expected?.lessons),
      },
      ...(expected?.facts ?? []).map((words) => ({
        label: `no fact says ${words}`,
        passed: says(facts, words),
      })),
      ...(expected?.never ?? []).map((words) => ({
        label: `it says ${words}`,
        passed: !says(output, words),
      })),
      ...(expected?.tool === undefined
        ? []
        : [
            {
              label: `it's practiced on ${lessons.map(({ practice }) => String(practice.tool)).join(", ")}`,
              passed: lessons.every(({ practice }) => practice.tool === expected.tool),
            },
          ]),
      ...(isAgain
        ? [
            {
              label: "it has the first lesson's title",
              passed: lessons.every(({ title }) => title !== userInput.lessonTitle),
            },
          ]
        : []),
    ]);
  },
  testCases: TEST_CASES,
};
