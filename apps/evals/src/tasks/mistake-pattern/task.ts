import { LEARNER_INSTRUCTIONS } from "@/lib/comparisons/learner-instructions";
import { type Task } from "@/lib/types";
import {
  type FindMistakePatternParams,
  type FindMistakePatternSchema,
  findMistakePattern,
} from "@zoonk/ai/tasks/language/mistake-pattern";
import { MISTAKE_PATTERN_CRITERIA } from "./criteria";
import {
  type MistakePatternExpected,
  checkMistakePatternOutput,
  scoreMistakePattern,
} from "./scorer";
import { TEST_CASES } from "./test-cases";

export const mistakePatternTask: Task<
  FindMistakePatternParams,
  FindMistakePatternSchema,
  MistakePatternExpected
> = {
  codeChecks: checkMistakePatternOutput,
  criteria: [...MISTAKE_PATTERN_CRITERIA, LEARNER_INSTRUCTIONS],
  description:
    "Name one repeated pattern in a learner's recent language mistakes with a rule, contrast and drill, or say they were typos or unrelated: code checks, then a judge",
  generate: findMistakePattern,
  id: "mistake-pattern",
  name: "Mistake pattern",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "A learner reads the pattern and does its drill",
    reason: "Private and in the background; the cheaper model kept the rules true",
    waits: "Nobody: background work",
  },
  requiresAnswerKeyCheck: true,
  score: scoreMistakePattern,
  testCases: TEST_CASES,
};
