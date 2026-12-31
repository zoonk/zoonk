import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { type ResearchSearchTool } from "./research-search-tools";
import { runSearchTask } from "./run-search-task";
import {
  TOPIC_FREQUENCY_LEVELS,
  type TopicFrequencySubject,
  toTopicFrequencyFinding,
} from "./topic-frequency-finding";

const topicSchema = z.object({
  appearances: z.number().int().nullable(),
  level: z.enum(TOPIC_FREQUENCY_LEVELS),
  topic: z.string(),
});

const schema = z.object({
  subjects: z.array(
    z.object({
      basis: z.string(),
      board: z.string().nullable(),
      sourceTitle: z.string().nullable(),
      sourceUrl: z.string().nullable(),
      subject: z.number().int(),
      topics: z.array(topicSchema),
    }),
  ),
});

export type TopicFrequencyInput = {
  board: string | null;
  exam: string;
  /** Topics in the notice's words. */
  subjects: TopicFrequencySubject[];
  today: string;
};

export type TopicFrequencyOptions = {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  searchTool?: ResearchSearchTool;
  useFallback?: boolean;
};

function formatSubjects(subjects: readonly TopicFrequencySubject[]): string {
  return subjects
    .map((subject, index) =>
      [
        `S${index + 1}. ${subject.name}`,
        ...subject.topics.map((topic, topicIndex) => `  S${index + 1}.${topicIndex + 1} ${topic}`),
      ].join("\n"),
    )
    .join("\n");
}

function buildUserPrompt(input: TopicFrequencyInput): string {
  return `
    TODAY: ${input.today}

${formatUntrustedInput({
  BOARD: input.board ?? "",
  EXAM: input.exam,
  SUBJECTS: formatSubjects(input.subjects),
})}
  `;
}

/** Looks up how often past papers asked each topic; `systemPrompt` says whose papers count. */
export async function searchTopicFrequency({
  input,
  systemPrompt,
  ...options
}: {
  analytics?: AiGenerationContext;
  fallbackModels: readonly string[];
  input: TopicFrequencyInput;
  model: string;
  reasoning: Reasoning;
  searchTool: ResearchSearchTool;
  serviceTier: ServiceTier | undefined;
  systemPrompt: string;
  task: string;
  useFallback?: boolean;
}) {
  const userPrompt = buildUserPrompt(input);

  const { isSearched, output, provenance, usage } = await runSearchTask({
    ...options,
    libraryInput: true,
    schema,
    systemPrompt,
    userPrompt,
  });

  const data = toTopicFrequencyFinding({
    board: input.board,
    isSearched,
    raw: output,
    subjects: input.subjects,
  });

  return { data, provenance, systemPrompt, usage, userPrompt };
}
