import { writeWritingPrompt } from "@zoonk/ai/tasks/items/write-writing-prompt";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";

/** What the model writes next, while the prompt's write and its pick use the test database. */
export function writePrompt() {
  vi.mocked(writeWritingPrompt).mockImplementationOnce(async ({ input }) =>
    taskResult({
      aspects: [
        {
          criterionId: "answer",
          description: "Explain one cause",
          kind: "definitePoint",
          points: null,
          steps: null,
        },
      ],
      assessedSkillIds: input.skills.map(({ id }) => id),
      context: null,
      criteria: [{ id: "answer", name: "Explain the cause", points: null }],
      keyPoints: ["Explain one cause"],
      lines: null,
      question: "Explain what happened.",
      sampleOutline: "State the cause, then explain it.",
      title: "Explain what happened",
    }),
  );
}
