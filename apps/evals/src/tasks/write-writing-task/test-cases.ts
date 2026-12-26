import { type TestCase } from "@/lib/types";
import { type WriteWritingTaskParams } from "@zoonk/ai/tasks/schools/write-writing-task";
import { type WritingKind } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { WRITING_CONTEXTS } from "../_fixtures/writing-contexts";

/** The kinds a teacher of this item would call right. Null is for what none of them reads. */
export type WritingTaskExpected = { kinds: readonly (WritingKind | null)[] };

export const TEST_CASES: TestCase<WritingTaskExpected, WriteWritingTaskParams>[] = [
  {
    expectations:
      "A story each student makes up, for readers they could really have. The text to read first is another story, which shows suspense, a place or people talking.",
    expected: { kinds: ["story"] },
    id: "pt-made-up-story",
    userInput: WRITING_CONTEXTS.story,
  },
  {
    expectations:
      "A whole short argument, where the request names how it opens and how its reasons are ordered. The texts give reasons for more than one side and settle nothing.",
    expected: { kinds: ["opinion"] },
    id: "en-one-piece-of-an-argument",
    userInput: WRITING_CONTEXTS.claims,
  },
  {
    expectations:
      "A poem or a poem to be seen, and nothing about paragraphs. No ready list of points reads one.",
    expected: { kinds: [null] },
    id: "pt-poem-no-rubric-reads",
    userInput: WRITING_CONTEXTS.poem,
  },
  {
    expectations:
      "A child of 8 takes a side on something of their own school day, in a paragraph or two, and can start alone.",
    expected: { kinds: ["opinion"] },
    id: "pt-children-opinion",
    userInput: WRITING_CONTEXTS.opinion,
  },
  {
    expectations:
      "A teenager writes for a reader and a place it would really be read, with a choice of their own, and nothing made up is told as news.",
    expected: { kinds: ["opinion", "report", "story"] },
    id: "pt-high-school-any-genre",
    userInput: WRITING_CONTEXTS.anyText,
  },
];
