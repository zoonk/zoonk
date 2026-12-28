import { type ActivityContent } from "./preview-steps";

/** A practice with one tool: its problem, its work and its hints. */
export type PreviewTool = {
  bridge: [title: string, text: string];
  content: ActivityContent;
  hints: [string, string];
  label: string;
};

export const explained = (explanation: string) => ({ explanation, kind: "interaction" });

export function choice(
  question: string,
  options: [text: string, reason: string, value?: number][],
) {
  return {
    kind: "choice",
    options: options.map(([text, reason, value], index) => ({
      id: `o${index}`,
      isCorrect: index === 0,
      reason,
      text,
      ...(value !== undefined && { value }),
    })),
    question,
  };
}
