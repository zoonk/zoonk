import { type Task } from "@/lib/types";
import { TASK_WAITS } from "@zoonk/ai/task-waits";
import {
  type WritingPromptInput,
  type WritingPromptOutput,
  writeWritingPrompt,
} from "@zoonk/ai/tasks/items/write-writing-prompt";
import { WRITE_WRITING_PROMPT_CRITERIA, checkWriteWritingPrompt } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const writeWritingPromptTask: Task<WritingPromptInput, WritingPromptOutput> = {
  codeChecks: checkWriteWritingPrompt,
  criteria: WRITE_WRITING_PROMPT_CRITERIA,
  description:
    "Write a shared practice question for one written task of an exam, with its private keyed aspects: code checks (the production validator, aspect points adding up, unused title, ENEM competences)",
  generate: ({ model, reasoning, useFallback, ...input }) =>
    writeWritingPrompt({
      input,
      model,
      reasoning,
      shared: true,
      useFallback,
      wait: TASK_WAITS["write-writing-prompt"],
    }),
  id: "write-writing-prompt",
  name: "Write writing prompt",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Learners answer the question and grading uses the private key",
    reason: "A misleading command or wrong key affects every learner who practices the question",
    waits: "Usually prepared ahead, but learners can wait when a question is missing",
  },
  requiresAnswerKeyCheck: true,
  testCases: TEST_CASES,
};
