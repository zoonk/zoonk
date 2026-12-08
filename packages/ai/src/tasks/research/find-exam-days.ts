import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { toExamDaysFinding } from "./exam-days-finding";
import systemPrompt from "./find-exam-days.prompt.md";
import { type ResearchSearchTool } from "./research-search-tools";
import { runSearchTask } from "./run-search-task";

export type { ExamDaysFinding, ExamDaysStatus } from "./exam-days-finding";

/**
 * At low reasoning on 5 cases run twice with this prompt (7 Dec 2026), Haiku 5.5 and Luna each
 * scored 9.70 (one ЕГЭ run said unknown) at $12.57/1k and $8.29/1k, $12.77/1k and $14.44/1k in the
 * round before; Flash scored 9.20 at $20.05/1k, taking ЕГЭ's days from a legal database's copy.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["openai/gpt-6-luna"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";
const defaultReasoning: Reasoning = "low";

const MAX_STEPS = 6;

const schema = z.object({
  dates: z.array(z.object({ date: z.string(), label: z.string(), passage: z.string() })),
  sourceTitle: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  status: z.enum(["official", "draft", "lastSitting", "unknown"]),
});

type FindExamDaysInput = {
  board: string | null;
  country: string | null;
  exam: string;
  language: string;
  today: string;
  /** The year of the edition the exam's notice is for. */
  year: number | null;
};

export type FindExamDaysParams = FindExamDaysInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  searchTool?: ResearchSearchTool;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

function buildUserPrompt(input: FindExamDaysInput): string {
  return `
    LANGUAGE: ${getPromptLanguageName({ language: input.language })}
    TODAY: ${input.today}

${formatUntrustedInput({
  BOARD: input.board ?? "",
  COUNTRY: input.country ?? "",
  EXAM: input.exam,
  YEAR: input.year === null ? "" : String(input.year),
})}
  `;
}

export async function findExamDays({
  analytics,
  model = defaultModel,
  reasoning = defaultReasoning,
  searchTool = defaultSearchTool,
  serviceTier,
  useFallback,
  ...input
}: FindExamDaysParams) {
  const userPrompt = buildUserPrompt(input);

  const { isSearched, output, provenance, usage } = await runSearchTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    maxSteps: MAX_STEPS,
    model,
    reasoning,
    schema,
    searchTool,
    serviceTier,
    systemPrompt,
    task: "find-exam-days",
    useFallback,
    userPrompt,
  });

  const data = toExamDaysFinding({ isSearched, raw: output });

  return { data, provenance, systemPrompt, usage, userPrompt };
}
