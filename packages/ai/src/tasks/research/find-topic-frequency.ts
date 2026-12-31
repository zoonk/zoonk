import "server-only";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import systemPrompt from "./find-topic-frequency.prompt.md";
import { type ResearchSearchTool } from "./research-search-tools";
import {
  type TopicFrequencyInput,
  type TopicFrequencyOptions,
  searchTopicFrequency,
} from "./topic-frequency-search";

export type { TopicFrequencyFinding } from "./topic-frequency-finding";

/**
 * Ratings are shared, so completeness wins: in its eval at low reasoning, Flash and Terra got every
 * case right, and the cheaper families missed Biology or rated a brand-new syllabus as if it had a
 * history. Gemini 4 Hydrogen scored a little lower than Flash for more.
 */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";
const defaultReasoning: Reasoning = "low";

export type FindTopicFrequencyParams = TopicFrequencyInput & TopicFrequencyOptions;

/** How often the exam's own past papers asked each topic: a plan teaches the ones asked most first. */
export function findTopicFrequency({
  analytics,
  model = defaultModel,
  reasoning = defaultReasoning,
  searchTool = defaultSearchTool,
  useFallback,
  ...input
}: FindTopicFrequencyParams) {
  return searchTopicFrequency({
    analytics,
    fallbackModels,
    input,
    model,
    reasoning,
    searchTool,
    serviceTier: taskServiceTier("find-topic-frequency"),
    systemPrompt,
    task: "find-topic-frequency",
    useFallback,
  });
}
