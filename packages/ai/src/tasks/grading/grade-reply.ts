import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { getPromptLanguageName } from "../_utils/prompt-language";
import instructions from "./grade-reply.prompt.md";

/**
 * On 111 replies × 3 runs (18 Dec 2026), Gemini Decision 2 accepted none of the 162 wrong runs and
 * refused 24 of 171 right ones at this cutoff, at $0.07 per 1k, 0.29 s p50 and 0.39 s p95; without
 * the model reply, on an earlier wording, it accepted 3 wrong runs. Every other model accepted wrong
 * replies: Jev 25, Jev 1.16.0 12 and GPT-6 Luna Decisions 24 on this prompt, and on that earlier
 * wording GPT-6 Luna without reasoning 2 (refusing 48 right ones), Claude Haiku 5.5 29, Gemini 3.5
 * Flash Lite 9 and Gemini 3.8 Flash 3, at 8.7 s p95. No other provider passes, and a fallback that
 * accepts wrong replies would teach mistakes, so a failed call has none and leaves the reply
 * unchecked.
 */
const EVALUATION_MODEL = "google/gemini-decision-2";

/** The highest wrong reply scored 0.19 and 147 of 171 right ones scored above this. */
const RIGHT_AT = 0.3;

type ReplyLine = { speaker: "learner" | "partner"; text: string };

export type GradeReplyInput = {
  learnerLanguage: string;
  targetLanguage: string;
  /** Who the learner talks to, as the conversation names them. */
  partner: string;
  /** Every line the learner saw, through the partner's latest. */
  conversation: readonly ReplyLine[];
  cue: string;
  /** The lesson's model reply: without it, wrong replies passed. */
  exampleReply: string;
  /** The learner's tiles in order, as the screen shows them. */
  reply: string;
};

function toInput(input: GradeReplyInput): Record<string, string> {
  // oxlint-disable-next-line eslint/sort-keys -- The model reads who and where before the reply it judges.
  return {
    LEARNER_LANGUAGE: getPromptLanguageName({ language: input.learnerLanguage }),
    PRACTICED_LANGUAGE: getPromptLanguageName({
      language: input.targetLanguage,
      userLanguage: input.learnerLanguage,
    }),
    PARTNER: input.partner,
    CONVERSATION: input.conversation
      .map((line) => `${line.speaker === "partner" ? "PARTNER" : "LEARNER"}: ${line.text}`)
      .join("\n"),
    CUE: input.cue,
    EXAMPLE_REPLY: input.exampleReply,
    REPLY: input.reply,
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
 * Whether a reply no listed answer matches is still right where the learner sent it. Throws when
 * the model doesn't answer, so the caller leaves the reply unchecked.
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
