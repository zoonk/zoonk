import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type LessonBriefParams } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";

export type LessonBriefExpected = {
  /** Words its facts have to hold, exactly as the learner's pages write them. */
  facts?: readonly string[];
  made: "drawing" | "tool";
  /** How many lessons its idea takes, or the fewest it can. Any number when absent. */
  lessons?: number | { atLeast: number };
  /** Words nothing in the answer may hold. */
  never?: readonly string[];
};

export type LessonBriefInput = OptionalCountry<
  Omit<LessonBriefParams, "analytics" | "libraryInput" | "model" | "reasoning" | "useFallback">
>;

export type LessonBriefCase = TestCase<LessonBriefExpected, LessonBriefInput>;
