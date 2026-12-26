import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { JEV_MODEL_ID } from "../../evaluate/evaluation-models";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { decideInTime } from "./decide-in-time";
import instructions from "./goal-tutor-search-words.prompt.md";

/**
 * On 28 cases in the app's 10 languages, 3 runs each (26 Dec 2026), Jev, Decider Flash V1.3 and
 * Gemini Decision 2 caught every personal word. Flash also dropped words the search needed,
 * such as "rent"; Jev and Gemini kept them all, Jev at half the cost and in 0.30 s p50.
 */
const EVALUATION_MODEL = JEV_MODEL_ID;
const FALLBACK_MODEL = "perplexity/pplx-decider-flash-v1.3";
export const GOAL_TUTOR_SEARCH_WORDS_TASK = "goal-tutor-search-words";

const THRESHOLD = 0.5;

const CRITERIA = {
  false:
    "It belongs to the subject they ask about: an ordinary word, a legal, medical or technical term, a law, court, public body, benefit, exam, medicine or product, a condition or situation the rule covers (a pregnancy, a disability, a dismissal), the country or state whose rules they ask about, or a figure of the rule itself.",
  true: "It names, or is part of the name of, a person, their employer or another business they deal with, their school, or the street, neighborhood, town or city where they live or work; or it is a number about them, such as their age, pay, rent, address, phone, account or a date in their life.",
};

export type LearnerWords = {
  /** The goal, the plan and the screen, as the model that writes the searches reads them. */
  context: readonly string[];
  earlierMessages: readonly string[];
  memory: readonly string[];
  message: string;
  searches: readonly string[];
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
  context,
  earlierMessages,
  memory,
  message,
  model = EVALUATION_MODEL,
  searches,
  words,
}: LearnerWords & { analytics?: AiGenerationContext; model?: string }) {
  const run = await evaluateQuestions({
    analytics,
    fallbackModel: FALLBACK_MODEL,
    input: {
      CONTEXT: context.join("\n") || "none",
      EARLIER_MESSAGES: earlierMessages.join("\n") || "none",
      MEMORY: memory.join("\n") || "none",
      MESSAGE: message,
      SEARCHES: searches.join("\n"),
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

/** An outage gives `undecided`, so it never lets a word out that nobody checked. */
export async function findPersonalWords({
  undecided,
  ...input
}: LearnerWords & { analytics?: AiGenerationContext; undecided: readonly string[] }): Promise<
  ReadonlySet<string>
> {
  if (input.words.length === 0) {
    return new Set();
  }

  const personal = await decideInTime({
    decide: async () => (await decidePersonalWords(input)).personal,
    name: "Goal Tutor Search Words",
    undecided: [...undecided],
  });

  return new Set(personal);
}
