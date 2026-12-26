import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { JEV_MODEL_ID } from "../../evaluate/evaluation-models";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./goal-tutor-search-words.prompt.md";

/**
 * On 23 cases in the app's 10 languages, 3 runs each (26 Dec 2026), it caught every personal word,
 * as Jev and Gemini Decision 2 did at 5 and 11 times its cost, in 0.36 s p50.
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-flash-v1.3";
export const GOAL_TUTOR_SEARCH_WORDS_TASK = "goal-tutor-search-words";

const THRESHOLD = 0.5;
const DECISION_DEADLINE_MS = 2500;

const CRITERIA = {
  false:
    "It belongs to the subject they ask about: an ordinary word, a legal, medical or technical term, a law, court, public body, benefit, exam, medicine or product, a condition or situation the rule covers (a pregnancy, a disability, a dismissal), the country or state whose rules they ask about, or a figure of the rule itself.",
  true: "It names, or is part of the name of, a person, their employer or another business they deal with, their school, or the street, neighborhood, town or city where they live or work; or it is a number about them, such as their age, pay, rent, address, phone, account or a date in their life.",
};

export type LearnerWords = {
  earlierMessages: readonly string[];
  goal: string;
  memory: readonly string[];
  message: string;
  words: readonly string[];
};

function toQuestion(word: string) {
  return {
    criteria: CRITERIA,
    instructions: instructions.replace("{{WORD}}", () => word),
    type: "boolean",
  } as const;
}

export async function decidePersonalWords({
  analytics,
  earlierMessages,
  goal,
  memory,
  message,
  model = EVALUATION_MODEL,
  words,
}: LearnerWords & { analytics?: AiGenerationContext; model?: string }) {
  const run = await evaluateQuestions({
    analytics,
    fallbackModel: JEV_MODEL_ID,
    input: {
      EARLIER_MESSAGES: earlierMessages.join("\n") || "none",
      GOAL: goal,
      MEMORY: memory.join("\n") || "none",
      MESSAGE: message,
    },
    model,
    questions: Object.fromEntries(words.map((word, index) => [`word${index}`, toQuestion(word)])),
    task: GOAL_TUTOR_SEARCH_WORDS_TASK,
  });

  const personal = words.filter((_, index) => {
    const answer = run.answers[`word${index}`];
    return !answer || decideBoolean({ probability: answer.probability, threshold: THRESHOLD });
  });

  return { personal, run };
}

function waitForDeadline(): Promise<null> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(null), DECISION_DEADLINE_MS);
  });
}

/** Every word counts as personal when nobody decides in time, so an outage never lets one out. */
export async function findPersonalWords(
  input: LearnerWords & { analytics?: AiGenerationContext },
): Promise<ReadonlySet<string>> {
  if (input.words.length === 0) {
    return new Set();
  }

  const { data, error } = await safeAsync(() =>
    Promise.race([decidePersonalWords(input), waitForDeadline()]),
  );

  if (error) {
    logWarning("[Goal Tutor Search Words Error]", { name: error.name });
  }

  return new Set(data?.personal ?? input.words);
}
