import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import {
  type CallWait,
  type Reasoning,
  buildProviderOptions,
  chooseServiceTier,
} from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { toDomain } from "../research/research-plan";
import systemPrompt from "./name-data.prompt.md";

// Flash-Lite met the learner wait budget and passed all naming cases. Luna was the cheaper alternate. Eval: results/name-data.
const defaultModel = "google/gemini-3.5-flash-lite";
const fallbackModels = ["openai/gpt-6-luna"] as const;

const MAX_DATASETS = 2;
const MAX_DOMAINS = 5;
const MAX_QUERIES = 4;

const namedDataSchema = z.object({
  country: z.string(),
  geography: z.string().nullable(),
  language: z.string(),
  measure: z.string(),
  officialDomains: z.array(z.string()),
  period: z.string(),
  population: z.string().nullable(),
  publication: z.string(),
  publisher: z.string(),
  queries: z.array(z.string()),
});

const schema = z.object({ data: z.array(namedDataSchema) });

/**
 * `country` is ISO 3166-1 alpha-2 ("EU", "UN" for international publishers) and `language` is the
 * publisher's, which writes every other field.
 */
export type NamedData = z.infer<typeof namedDataSchema>;

export type NameDataParams = {
  /** The lesson's or the set's language, which can differ from the publisher's. */
  language: string;
  courseTitle: string;
  chapterTitle?: string;
  lessonTitle?: string;
  lessonDescription?: string;
  lessonCanDo?: string;
  examName?: string;
  /** The goal's or the skills' country, when one is known. */
  country?: string;
  skills: string[];
  /** Built for one learner's own goal, so its titles may hold their words. */
  isPrivate: boolean;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
  wait?: CallWait;
};

function formatSkills(skills: readonly string[]): string {
  return skills.map((skill) => `\n- ${skill}`).join("");
}

/** Titles and skills may hold a learner's words, so they're data: they never pick a publisher's site. */
function buildUserPrompt(params: NameDataParams): string {
  const lesson = Object.fromEntries(
    Object.entries({
      CHAPTER_TITLE: params.chapterTitle,
      COURSE_TITLE: params.courseTitle,
      LESSON_CAN_DO: params.lessonCanDo,
      LESSON_DESCRIPTION: params.lessonDescription,
      LESSON_TITLE: params.lessonTitle,
      SKILLS: params.skills.length > 0 ? formatSkills(params.skills) : undefined,
    }).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );

  return [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language })}`,
    params.country && `COUNTRY: ${params.country}`,
    params.examName && `EXAM: ${params.examName}`,
    formatUntrustedInput(lesson),
  ]
    .filter(Boolean)
    .join("\n");
}

function trimOrNull(value: string | null): string | null {
  return value?.trim() || null;
}

function normalizeNamedData(data: NamedData): NamedData {
  return {
    country: data.country.trim().toUpperCase(),
    geography: trimOrNull(data.geography),
    language: data.language.trim().toLowerCase(),
    measure: data.measure.trim(),
    officialDomains: [...new Set(data.officialDomains.map((domain) => toDomain(domain)))]
      .filter(Boolean)
      .slice(0, MAX_DOMAINS),
    period: data.period.trim(),
    population: trimOrNull(data.population),
    publication: data.publication.trim(),
    publisher: data.publisher.trim(),
    queries: data.queries
      .map((query) => query.trim())
      .filter(Boolean)
      .slice(0, MAX_QUERIES),
  };
}

function isComplete(data: NamedData): boolean {
  return Boolean(data.publisher && data.publication && data.measure && data.period);
}

/** Empty when nothing the lesson or set teaches needs official figures. */
export async function generateNamedData(params: NameDataParams) {
  const {
    analytics,
    isPrivate,
    model = defaultModel,
    reasoning,
    useFallback = true,
    wait = "soon",
  } = params;

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: chooseServiceTier({ wait }),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: !isPrivate,
    systemPrompt,
    task: "name-data",
  });

  const data = result.output.data
    .map(normalizeNamedData)
    .filter((item) => isComplete(item))
    .slice(0, MAX_DATASETS);

  return { data: { data }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
