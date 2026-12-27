import { scoreCheckShare } from "@/lib/score";
import { type OptionalCountry, type Task } from "@/lib/types";
import { type LessonBriefParams, briefLesson } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";
import { type LessonBriefExpected, TEST_CASES } from "./test-cases";

type LessonBriefOutput = Awaited<ReturnType<typeof briefLesson>>["data"];

export const lessonBriefTask: Task<
  OptionalCountry<Omit<LessonBriefParams, "analytics" | "libraryInput">>,
  LessonBriefOutput,
  LessonBriefExpected
> = {
  description:
    "Decide a lesson's one idea, what's true about it, and whether a drawing can teach it",
  generate: (input) =>
    briefLesson({ ...input, country: input.country ?? null, libraryInput: true }),
  id: "lesson-brief",
  name: "Lesson brief",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The models that draw the lesson and write its words read it",
    reason: "Everything the lesson teaches starts from its facts",
    waits: "A learner may be waiting for the lesson",
  },
  score: ({ output, testCase }) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What this task's `generate` returned.
    const { lessons, made } = JSON.parse(output) as LessonBriefOutput;
    const { expected } = testCase;

    return scoreCheckShare([
      { label: `made is ${made}`, passed: made === expected?.made },
      {
        label: `${String(lessons.length)} lessons`,
        passed: !expected?.lessons || lessons.length === expected.lessons,
      },
    ]);
  },
  testCases: TEST_CASES,
};
