import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type OptionalCountry, type Task } from "@/lib/types";
import { type LessonSpecParams, generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { LESSON_SPEC_CRITERIA } from "./criteria";
import { checkLessonSpecOutput, scoreLessonSpec } from "./scorer";
import { TEST_CASES } from "./test-cases";
import { type LessonSpecExpected } from "./visual-test-cases";

type LessonSpecOutput = Awaited<ReturnType<typeof generateLessonSpec>>["data"];

export const lessonSpecTask: Task<
  OptionalCountry<LessonSpecParams>,
  LessonSpecOutput,
  LessonSpecExpected
> = {
  codeChecks: checkLessonSpecOutput,
  criteria: LESSON_SPEC_CRITERIA,
  description:
    "Plan a lesson before it's written: 1 to 3 skills, a 5 to 16 screen plan with checks, activities and visuals, split when it doesn't fit",
  generate: async (input) => {
    const result = await generateLessonSpec({ ...input, country: input.country ?? null });
    return { ...result, data: { ...result.data, practiceFit: result.trace } };
  },
  id: "lesson-spec",
  name: "Lesson spec",
  priorities: {
    comparison: {
      criteria: {
        activitiesAndVisuals: "counts",
        levelAndScope: "counts",
        oneIdea: "counts",
        screenPlan: "counts",
      },
      preference: "canBlock",
      trade: COMPARISON_TRADES.core,
    },
    distribution: "shared",
    first: "quality",
    reads: "The lesson writer reads the plan",
    reason: "Every shared lesson is built from it",
    waits: "A learner may be waiting for the lesson being planned",
  },
  requiresAnswerKeyCheck: true,
  score: scoreLessonSpec,
  testCases: TEST_CASES,
};
