import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { getPromptLanguageName } from "../_utils/prompt-language";
import instructions from "./grade-reply.prompt.md";

/**
 * The only model that accepted no wrong reply in the `grade-reply` eval. A fallback that accepts
 * wrong replies would teach mistakes, so there is none and a failed call leaves the reply
 * unchecked.
 */
const EVALUATION_MODEL = "google/gemini-decision-2";

/** Above every wrong reply in the eval, and below most right ones. */
const RIGHT_AT = 0.25;

type ReplyLine = { speaker: "learner" | "partner"; text: string };

export type GradeReplyInput = {
  learnerLanguage: string;
  /** The language the tiles are in. */
  targetLanguage: string;
  /** Who the learner talks to, as the conversation names them. A line on its own has neither. */
  partner?: string;
  /** Every line the learner saw, through the partner's latest. */
  conversation?: readonly ReplyLine[];
  /** What to say: a conversation's cue, or a line's meaning. */
  cue: string;
  /** The lesson's model reply: without it, wrong replies passed. */
  exampleReply: string;
  /** The learner's tiles in order, as the screen shows them. */
  reply: string;
};

function toInput(input: GradeReplyInput): Record<string, string> {
  // The model reads who and where before the reply it judges.
  return {
    LEARNER_LANGUAGE: getPromptLanguageName({ language: input.learnerLanguage }),
    PRACTICED_LANGUAGE: getPromptLanguageName({
      language: input.targetLanguage,
      userLanguage: input.learnerLanguage,
    }),
    ...(input.partner && { PARTNER: input.partner }),
    ...(input.conversation && {
      CONVERSATION: input.conversation
        .map((line) => `${line.speaker === "partner" ? "PARTNER" : "LEARNER"}: ${line.text}`)
        .join("\n"),
    }),
    CUE: input.cue,
    EXAMPLE_REPLY: input.exampleReply,
    // A tile keeps the capital its own line opens with, and inside another order it read as a mistake.
    REPLY: input.reply.toLocaleLowerCase(input.targetLanguage),
  };
}

export const gradeReplyClassifier = {
  question: {
    criteria: {
      false:
        "Unnatural or ungrammatical here, or it misses, changes or contradicts something the cue asks.",
      true: "A native speaker would naturally say it here, and it does everything the cue asks.",
    },
    instructions,
    type: "boolean",
  } as const,
  threshold: RIGHT_AT,
  toInput,
};

type ReplyGrade = EvaluationRunDetails & { isCorrect: boolean; probability: number };

/**
 * Whether a line built from tiles that no listed answer matches is still right. Throws when the
 * model doesn't answer, so the caller leaves it unchecked.
 */
export async function gradeReply({
  analytics,
  ...input
}: GradeReplyInput & { analytics?: AiGenerationContext }): Promise<ReplyGrade> {
  const { answers, ...run } = await evaluateQuestions({
    analytics,
    input: toInput(input),
    // The reply is saved with the learner's attempt anyway.
    keepInput: true,
    model: EVALUATION_MODEL,
    questions: { isCorrect: gradeReplyClassifier.question },
    task: "grade-reply",
  });

  const { probability } = answers.isCorrect;

  return { ...run, isCorrect: decideBoolean({ probability, threshold: RIGHT_AT }), probability };
}
