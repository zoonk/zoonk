import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./question-generality.prompt.md";

/**
 * At the 0.6 cutoff on 16 cases × 3 runs (11 Dec 2026), Decider Flash V1.3 and Jev got all 48 right
 * (EN 18/18, PT 30/30) at $0.0044 and $0.0281 per 1k decisions. Decider V1.3 shared a personal
 * answer 3 times, as both V1.2 Deciders had. On 17 Dec 2026, Jev 1.16.0 also got all 48 at $0.0141
 * and a p50 of 0.26 s, where Microsoft Decision-1, the fallback before, got all 48 at $0.0181 and 0.42 s.
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-flash-v1.3";
const FALLBACK_EVALUATION_MODEL = "typesafe-ai/jev-1.16.0";

/**
 * Sharing a personal answer with strangers is worse than generating one more
 * explanation, so only a confident "general" is shared.
 */
const GENERAL_AT = 0.6;

export const questionGeneralityClassifier = {
  question: {
    criteria: {
      false:
        "A useful answer depends on the asker's own situation, data, documents or decisions, so it can't be shared.",
      true: "The explanation would be the same for anyone who asks, so it can be shared.",
    },
    instructions,
    type: "boolean",
  } as const,
  threshold: GENERAL_AT,
  toInput: ({ question }: { question: string }) => ({ QUESTION: question }),
};

type QuestionGenerality = EvaluationRunDetails & { isGeneral: boolean; probability: number };

export async function classifyQuestionGenerality({
  analytics,
  question,
}: {
  /** The asker, so the logged question goes away with them. */
  analytics?: AiGenerationContext;
  question: string;
}): Promise<QuestionGenerality> {
  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel: FALLBACK_EVALUATION_MODEL,
    input: questionGeneralityClassifier.toInput({ question }),
    // The question is stored with the goal that asked it.
    keepInput: true,
    model: EVALUATION_MODEL,
    questions: { isGeneral: questionGeneralityClassifier.question },
    task: "question-generality",
  });

  const { probability } = answers.isGeneral;
  const isGeneral = decideBoolean({ probability, threshold: GENERAL_AT });

  return { ...run, isGeneral, probability };
}
