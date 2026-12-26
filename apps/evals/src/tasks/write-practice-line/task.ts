import { type Task } from "@/lib/types";
import { type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import {
  type WritePracticeLineParams,
  writePracticeLine,
} from "@zoonk/ai/tasks/practice/write-practice-line";
import { WRITE_PRACTICE_LINE_CRITERIA } from "./criteria";
import { checkPracticeLine } from "./scorer";
import { TEST_CASES } from "./test-cases";

export type PracticeLineCase = Pick<
  WritePracticeLineParams,
  "channel" | "language" | "said" | "turn"
> & { scene: PracticeScene };

export const writePracticeLineTask: Task<
  Omit<WritePracticeLineParams, "speaker"> & PracticeLineCase,
  { words: string }
> = {
  codeChecks: checkPracticeLine,
  criteria: WRITE_PRACTICE_LINE_CRITERIA,
  description: "Say the other person's next line in the mood our rules picked",
  generate: ({ scene, ...input }) => writePracticeLine({ ...input, speaker: scene }),
  id: "write-practice-line",
  latencyBudget: { p50: 2, p95: 4 },
  name: "Practice line",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Somebody practicing a hard conversation, as the other person's message or voice",
    reason:
      "A line that's too nice, too polished or gives the answer away makes the practice worthless. Within the wait, believable wins.",
    waits: "Somebody waits for the answer in a live chat",
  },
  testCases: TEST_CASES,
};
