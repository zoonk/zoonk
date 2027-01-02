import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type LessonBriefParams } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";

export type LessonBriefExpected = {
  /** Words its facts have to hold, exactly as the learner's pages write them. */
  facts?: readonly string[];
  /** What its facts say, each before the next, such as where a program comes from, then its command. */
  factsInOrder?: readonly string[];
  made: "drawing" | "tool";
  /** How many lessons its idea takes, or the fewest it can. Any number when absent. */
  lessons?: number | { atLeast: number };
  /** The tool its lessons are practiced on, or null when none has them do it. Any when absent. */
  tool?: string | null;
  /** Words nothing in the answer may hold. */
  never?: readonly string[];
};

export type LessonBriefInput = OptionalCountry<
  Omit<
    LessonBriefParams,
    "analytics" | "libraryInput" | "model" | "reasoning" | "tools" | "useFallback"
  >
>;

export type LessonBriefCase = TestCase<LessonBriefExpected, LessonBriefInput>;
