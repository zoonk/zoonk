import "server-only";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import systemPrompt from "./find-board-topic-frequency.prompt.md";
import { type ResearchSearchTool } from "./research-search-tools";
import {
  type TopicFrequencyInput,
  type TopicFrequencyOptions,
  searchTopicFrequency,
} from "./topic-frequency-search";

/** `find-topic-frequency`'s, which reads the same pages for the same answer about one exam. */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";
const defaultReasoning: Reasoning = "low";

export type FindBoardTopicFrequencyParams = TopicFrequencyInput & {
  board: string;
} & TopicFrequencyOptions;

/**
 * How often the exam's board asks each topic in its other exams, for a subject nobody counted this
 * exam's own papers on. It orders topics and is never shown as this exam's.
 */
export function findBoardTopicFrequency({
  analytics,
  model = defaultModel,
  reasoning = defaultReasoning,
  searchTool = defaultSearchTool,
  useFallback,
  ...input
}: FindBoardTopicFrequencyParams) {
  return searchTopicFrequency({
    analytics,
    fallbackModels,
    input,
    model,
    reasoning,
    searchTool,
    serviceTier: taskServiceTier("find-board-topic-frequency"),
    systemPrompt,
    task: "find-board-topic-frequency",
    useFallback,
  });
}
