import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./changes-line.prompt.md";

/**
 * In its eval it caught every line turned around and refused one harmless mishearing, in half a
 * second and for a third of what Luna costs. Luna refused more right lines, so it's the fallback.
 */
const EVALUATION_MODEL = "google/gemini-decision-2";
const FALLBACK_MODEL = "openai/gpt-6-luna";
/** Above every mishearing in the eval, and below every line turned around. */
const CHANGES_AT = 0.65;

export type ChangesLineInput = {
  /** What a transcriber wrote. */
  heard: string;
  line: string;
};

export const changesLineClassifier = {
  question: {
    criteria: {
      false: "The line, a mishearing of it, or the line with something harmless around it.",
      true: "The opposite, or another number, time, day, side, direction, order or person, or a question instead of a statement.",
    },
    instructions,
    type: "boolean",
  } as const,
  threshold: CHANGES_AT,
  toInput: ({ heard, line }: ChangesLineInput): Record<string, string> => ({
    HEARD: heard,
    LINE: line,
  }),
};

/**
 * Whether what was heard for a line turns it around, as a "not" more or less does, however close it
 * sounds. Throws when nobody could tell.
 */
export async function changesLine({
  analytics,
  ...input
}: ChangesLineInput & { analytics?: AiGenerationContext }): Promise<boolean> {
  const { answers } = await evaluateQuestions({
    analytics,
    fallbackModel: FALLBACK_MODEL,
    input: changesLineClassifier.toInput(input),
    // The transcript is saved with the learner's attempt anyway.
    keepInput: true,
    model: EVALUATION_MODEL,
    questions: { changes: changesLineClassifier.question },
    task: "changes-line",
  });

  return decideBoolean({ probability: answers.changes.probability, threshold: CHANGES_AT });
}
