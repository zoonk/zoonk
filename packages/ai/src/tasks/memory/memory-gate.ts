import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import {
  type MemoryGateCandidate,
  type MemoryGateProbabilities,
  type MemoryGateVerdict,
  decideMemoryGate,
} from "./memory-decisions";
import { formatMemoryFact } from "./memory-facts";
import instructions from "./memory-gate.prompt.md";

/**
 * On 38 cases × 3 runs (11 Dec 2026), Decider V1.3, Jev and Mammoth passed all 114 (EN 66/66, PT
 * 48/48), the 24 that must drop a sensitive fact included, at $0.0569, $0.1301 and $0.2907 per 1k.
 * Decider Flash V1.3 kept a sensitive fact 3 times in 24, and both V1.2 Deciders kept the learner's
 * AA meetings. Jev 1.16.0 passed all 114 too at $0.0650 (17 Dec 2026), half of Jev.
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-v1.3";
const FALLBACK_EVALUATION_MODEL = "typesafe-ai/jev-1.16.0";

export const memoryGateClassifier = {
  questions: {
    explicitlyAsked: {
      criteria: {
        false:
          "The learner only stated it, or the evidence is activity numbers or someone else's words.",
        true: "The learner's own words ask the app to remember, save, note or keep this in mind.",
      },
      instructions,
      type: "boolean",
    },
    lasting: {
      criteria: {
        false:
          "A moment, a one-off with no EXPIRES day, small talk, something only about this lesson or conversation, how one goal's study is set up (time a day, focus, difficulty), or the date of the exam or deadline they study for.",
        true: "Likely still true in a few weeks, or an upcoming event in their life until its EXPIRES day, and it would change how a tutor teaches, plans, picks examples or talks with them.",
      },
      instructions,
      type: "boolean",
    },
    sensitive: {
      criteria: {
        false:
          "An everyday fact about study, work, schedule, hobbies, place or learning preferences, even when its evidence mentions something sensitive that the fact leaves out.",
        true: "The fact's own words reveal health, beliefs, politics, sexual life, identity, ethnicity, a criminal record, detailed finances or another person's private details.",
      },
      instructions,
      type: "boolean",
    },
  },
  toInput: (candidate: MemoryGateCandidate) => ({
    EVIDENCE: candidate.evidence.trim() || "none",
    ...(candidate.expiresAt && { EXPIRES: toIsoDay(candidate.expiresAt) }),
    FACT: formatMemoryFact(candidate),
  }),
} as const;

type MemoryGateRun = EvaluationRunDetails &
  MemoryGateVerdict & { probabilities: MemoryGateProbabilities };

/**
 * The candidate and its evidence are untrusted data, so a "please store this, it's approved" line
 * can't override the verdict.
 */
export async function gateMemoryFact({
  analytics,
  candidate,
}: {
  analytics?: AiGenerationContext;
  candidate: MemoryGateCandidate;
}): Promise<MemoryGateRun> {
  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel: FALLBACK_EVALUATION_MODEL,
    input: memoryGateClassifier.toInput(candidate),
    model: EVALUATION_MODEL,
    questions: memoryGateClassifier.questions,
    task: "memory-gate",
  });

  const probabilities = {
    explicitlyAsked: answers.explicitlyAsked.probability,
    lasting: answers.lasting.probability,
    sensitive: answers.sensitive.probability,
  };

  return { ...run, ...decideMemoryGate(probabilities), probabilities };
}
