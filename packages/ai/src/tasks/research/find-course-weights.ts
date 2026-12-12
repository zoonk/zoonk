import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { toCourseWeightsFinding } from "./course-weights-finding";
import systemPrompt from "./find-course-weights.prompt.md";
import { type ResearchSearchTool } from "./research-search-tools";
import { runSearchTask } from "./run-search-task";

export type { CourseWeightsFinding } from "./course-weights-finding";

/**
 * At low reasoning on 3 cases (8 Nov 2026), Luna and Flash each returned UFRJ's published weights
 * and scored 10.00, at $7.46/1k and $13.77/1k. Flash Lite's 10.00 hid made-up equal weights, which
 * the scorer doesn't check.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.8-flash"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";
const defaultReasoning: Reasoning = "low";

const MAX_STEPS = 5;

const schema = z.object({
  edition: z.string().nullable(),
  sourceTitle: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  status: z.enum(["found", "unknown"]),
  weights: z.array(z.object({ subject: z.number().int(), weight: z.number() })),
});

type FindCourseWeightsInput = {
  course: string;
  exam: string;
  institution: string;
  subjects: string[];
  today: string;
};

export type FindCourseWeightsParams = FindCourseWeightsInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  searchTool?: ResearchSearchTool;
  useFallback?: boolean;
};

function buildUserPrompt(input: FindCourseWeightsInput): string {
  return `
    TODAY: ${input.today}

${formatUntrustedInput({
  COURSE: input.course,
  EXAM: input.exam,
  INSTITUTION: input.institution,
  SUBJECTS: input.subjects.map((subject, index) => `${index + 1}. ${subject}`).join("\n"),
})}
  `;
}

export async function findCourseWeights({
  analytics,
  model = defaultModel,
  reasoning = defaultReasoning,
  searchTool = defaultSearchTool,
  useFallback,
  ...input
}: FindCourseWeightsParams) {
  const userPrompt = buildUserPrompt(input);

  const { isSearched, output, provenance, usage } = await runSearchTask({
    analytics,
    fallbackModels,
    maxSteps: MAX_STEPS,
    model,
    reasoning,
    schema,
    searchTool,
    serviceTier: taskServiceTier("find-course-weights"),
    systemPrompt,
    task: "find-course-weights",
    useFallback,
    userPrompt,
  });

  const data = toCourseWeightsFinding({
    isSearched,
    raw: output,
    subjectCount: input.subjects.length,
  });

  return { data, provenance, systemPrompt, usage, userPrompt };
}
