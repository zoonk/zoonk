import { type OptionalCountry, type Task } from "@/lib/types";
import { type WriteItemSetParams, type WrittenItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import { WRITE_ITEM_SET_CRITERIA } from "./criteria";
import { checkWriteItemSetOutput, scoreWriteItemSet } from "./scorer";
import { TEST_CASES } from "./test-cases";
import { writeItemSetWithDrawing } from "./with-drawing";

export const writeItemSetTask: Task<OptionalCountry<WriteItemSetParams>, WrittenItemSet> = {
  codeChecks: checkWriteItemSetOutput,
  criteria: WRITE_ITEM_SET_CRITERIA,
  description:
    "Write one question set for an exam: an original passage, case or chart and several questions that need it, each with the stimulus words that settle it: code checks (stimulus length and kind, evidence found in the stimulus, skills, item checks), then a judge on right keys, needing the stimulus and exam realism",
  generate: (input) => writeItemSetWithDrawing({ ...input, country: input.country ?? null }),
  id: "write-item-set",
  name: "Write item set",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner practices the items",
    reason: "Shared items; a pricier model's small gain wasn't worth ten times the cost",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  requiresAnswerKeyCheck: true,
  score: scoreWriteItemSet,
  testCases: TEST_CASES,
};
