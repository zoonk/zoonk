import "server-only";
import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import template from "./name-topics.prompt.md";
import { TOPIC_PICTURES } from "./topic-pictures";

/**
 * On the sixty topics of the `name-topics` eval (31 Dec 2026) Haiku kept to the list of pictures and to what tells
 * neighbors apart. Luna, at a third of the cost, named pictures that aren't on the list for one topic in five.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["openai/gpt-6-luna"] as const;

/** What one call names: enough neighbors to tell apart, and few enough to answer them all. */
export const TOPICS_A_CALL = 40;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order. */
const schema = z.object({
  topics: z.array(z.object({ topic: z.int(), name: z.string(), picture: z.string() })),
});
/* oxlint-enable eslint/sort-keys */

export type TopicToName = {
  grades: string;
  /** What the topic sits under in its curriculum. */
  heading: string | null;
  subject: string;
  text: string;
};

export type TopicName = { name: string; picture: string | null };

export type NameTopicsParams = {
  analytics?: AiGenerationContext;
  language: string;
  model?: string;
  reasoning?: Reasoning;
  topics: readonly TopicToName[];
  useFallback?: boolean;
};

function toLine({ grades, heading, subject, text }: TopicToName, index: number): string {
  const place = [subject, grades, heading].filter(Boolean).join(" | ");
  return `${index + 1}. [${place}] ${text.replaceAll(/\s+/gu, " ").trim()}`;
}

function toName(name: string): string {
  return replaceEmDashes(name)
    .replaceAll(/[*_`]/gu, "")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .replace(/(?<!\.)\.$/u, "");
}

/**
 * A short name and a picture for each topic, in their order. Null for one the model skipped, and a picture that
 * isn't on the list is left out. A teacher may have typed the texts, so no provider may train on them.
 */
export async function nameTopics({
  analytics,
  language,
  model = defaultModel,
  reasoning = "low",
  topics,
  useFallback = true,
}: NameTopicsParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template,
  }).replace("{{PICTURES}}", [...TOPIC_PICTURES].join(", "));

  const userPrompt = formatUntrustedInput({
    TOPICS: topics.map((topic, index) => toLine(topic, index)).join("\n"),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: false,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("name-topics"),
    systemPrompt,
    task: "name-topics",
    useFallback,
    userPrompt,
  });

  const answers = new Map(result.output.topics.map((one) => [one.topic, one]));

  const data = topics.map((_, index): TopicName | null => {
    const answer = answers.get(index + 1);
    const name = toName(answer?.name ?? "");

    return answer && name
      ? { name, picture: TOPIC_PICTURES.has(answer.picture) ? answer.picture : null }
      : null;
  });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
