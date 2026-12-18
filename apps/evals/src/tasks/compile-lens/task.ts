import { type Task } from "@/lib/types";
import {
  type CompileLensInput,
  type CompiledLensEntry,
  compileLens,
} from "@zoonk/ai/tasks/profile/compile-lens";
import { type CompileLensExpected, scoreCompileLens } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const compileLensTask: Task<
  CompileLensInput,
  { entries: CompiledLensEntry[] },
  CompileLensExpected
> = {
  description:
    "Turns a learner's own sentences about how they learn into a goal's lesson settings: where examples come from, what leads a screen, and the lesson order",
  generate: compileLens,
  id: "compile-lens",
  name: "Compile lens",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code reads the settings when it writes and orders the learner's lessons",
    reason: "Each learner's sentences compile once per change; code checks every entry",
    waits: "Nobody waits: it runs after the learner saves a sentence",
  },
  score: scoreCompileLens,
  testCases: TEST_CASES,
};
