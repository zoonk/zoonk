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
 * At low reasoning on 5 cases run twice with `read_page` (8 Dec 2026), scored as the recorder
 * checks each answer against the app's own download: Luna 9.40 at $13.20/1k, Haiku 5.5 9.10 at
 * $17.06/1k, Flash 7.60 at $86.98/1k. Where Russian government sites resolve, ЕГЭ found its 2027
 * draft day in 2 of 3 Luna runs and 1 of 3 Haiku runs, each from a host the recorder refuses.
 * At low on 5 cases × 2 runs (9 Dec 2026), Luna scored 8.90 at $9.54/1k inside the wait budget and
 * Haiku 9.40 at $14.12/1k over it.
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
