import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { toExamDaysFinding } from "./exam-days-finding";
import systemPrompt from "./find-exam-days.prompt.md";
import { type ReadPage, createReadPageTool } from "./read-page-tool";
import { type ResearchSearchTool } from "./research-search-tools";
import { runSearchTask } from "./run-search-task";

export type { ExamDaysFinding, ExamDaysStatus } from "./exam-days-finding";

/**
 * In the `find-exam-days` eval, Luna at low scored close to Haiku 5.5 for less and inside the wait
 * budget, which Haiku passed (9 Dec 2026). Gemini 3.8 Flash scored lower at several times the
 * price.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";
const defaultReasoning: Reasoning = "low";

const schema = z.object({
  dates: z.array(z.object({ date: z.string(), label: z.string(), passage: z.string() })),
  oneDatePerCandidate: z.boolean(),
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
  /** Our own download of a page, which is what core checks each day's quote against. */
  readPage: ReadPage;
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
  readPage,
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
    model,
    reasoning,
    schema,
    searchTool,
    serviceTier,
    systemPrompt,
    task: "find-exam-days",
    tools: { read_page: createReadPageTool(readPage) },
    useFallback,
    userPrompt,
  });

  const data = toExamDaysFinding({ isSearched, raw: output });

  return { data, provenance, systemPrompt, usage, userPrompt };
}
