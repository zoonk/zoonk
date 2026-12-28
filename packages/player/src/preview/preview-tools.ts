import { type PreviewEntry, entry } from "./preview-entry";
import { activityStep } from "./preview-steps";
import { caseTools } from "./preview-tools-cases";
import { codeTools } from "./preview-tools-code";
import { performedTools } from "./preview-tools-performed";

const TOOLS = { ...caseTools, ...codeTools, ...performedTools };

/** Every tool a lesson outside languages practices with, from its first screen to its last. */
export const toolEntries: PreviewEntry[] = Object.entries(TOOLS).map(
  ([id, { bridge, content, hints, label }]) =>
    entry({
      group: "Practice with a tool",
      id: `tool-${id}`,
      label,
      lesson: { language: "pt" },
      screen: (stepId) =>
        activityStep({
          content: {
            ...content,
            practice: {
              bridge: { text: bridge[1], title: bridge[0] },
              hints: hints.map((text) => ({ text })),
            },
          },
          id: stepId,
        }),
    }),
);
