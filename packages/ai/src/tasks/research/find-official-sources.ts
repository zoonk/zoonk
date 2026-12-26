import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { toLettersAndDigits } from "@zoonk/utils/string";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { selectPromptVariants } from "../_utils/prompt-variants";
import promptTemplate from "./find-official-sources.prompt.md";
import { type ReadPage, createReadPageTool } from "./read-page-tool";
import {
  type ExamResearchPlan,
  type ResearchSearchPlan,
  type ResearchTopic,
} from "./research-plan";
import { type ResearchSearchTool } from "./research-search-tools";
import { runSearchTask } from "./run-search-task";

/**
 * With Parallel on 15 cases (8 Nov 2026), Flash scored 10.00 at $18.94/1k; Flash Lite (9.87,
 * $9.46/1k) missed the IELTS Speaking page, even at high reasoning. Haiku 5.5 (9.80) is an outage
 * route only: it missed a downloadable notice copy. On 18 Nov 2026 Gemini 4 Hydrogen scored 9.50 at
 * $147/1k against Flash's 9.88 at $16.47/1k; GPT-6.2 Sol scored 10.00 at $124/1k.
 */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";

const MAX_OTHER_DOCUMENTS = 6;

const DOCUMENT_TYPES = [
  "notice",
  "correction",
  "annex",
  "syllabus",
  "pastPaper",
  "officialPage",
  "terms",
  "law",
  "documentation",
  "other",
] as const;

const documentSchema = z.object({
  documentType: z.enum(DOCUMENT_TYPES),
  kind: z.enum(["official", "secondary"]),
  publisher: z.string().nullable(),
  reason: z.string(),
  title: z.string(),
  url: z.string(),
});

const schema = z.object({ board: z.string().nullable(), documents: z.array(documentSchema) });

const guidelineDocumentSchema = documentSchema.extend({ edition: z.string().nullable() });

type Answer = z.infer<typeof schema>;

function answerSchema(topic?: ResearchTopic) {
  const answer =
    topic === "guideline" ? schema.extend({ documents: z.array(guidelineDocumentSchema) }) : schema;

  return answer.omit({ ...(topic !== "exam" && { board: true }) });
}

export type FoundSourceDocument = z.infer<typeof documentSchema> & { edition?: string | null };

const YEAR = /^(?:19|20)\d{2}$/u;

/** A bare number that isn't a year can be about anything else: the 2 of "2nd edition" in "type 2 diabetes". */
function namesEdition({ named, title }: { named: string; title: string }): boolean {
  const titleWords = toLettersAndDigits(title);
  const edition = toLettersAndDigits(named);
  const numbers = edition.match(/\d+/gu) ?? [];
  const titleNumbers: string[] = titleWords.match(/\d+/gu) ?? [];

  return (
    (!/^\d+$/u.test(edition) && ` ${titleWords} `.includes(` ${edition} `)) ||
    (numbers.length > 0 &&
      numbers.every((number) => YEAR.test(number) && titleNumbers.includes(number)))
  );
}

/**
 * A guideline's title often stays the same across editions, so its edition is kept beside it unless
 * the title names it. It stays out of the title: a publisher can revise a guideline at its address.
 */
function keepUnnamedEdition(document: FoundSourceDocument): FoundSourceDocument {
  const named = document.edition?.trim();

  if (!named) {
    return document;
  }

  return { ...document, edition: namesEdition({ named, title: document.title }) ? null : named };
}

/** The reading needs all of a notice: a correction or annex left out loses its counts or dates. */
const NOTICE_PARTS: ReadonlySet<FoundSourceDocument["documentType"]> = new Set([
  "notice",
  "correction",
  "annex",
  "syllabus",
]);

function keepNoticeParts(documents: FoundSourceDocument[]): FoundSourceDocument[] {
  const others = new Set(
    documents
      .filter((document) => !NOTICE_PARTS.has(document.documentType))
      .slice(0, MAX_OTHER_DOCUMENTS),
  );

  return documents.filter(
    (document) => NOTICE_PARTS.has(document.documentType) || others.has(document),
  );
}

type SearchedPlan = Pick<ResearchSearchPlan, "country" | "name" | "officialDomains" | "queries"> &
  Partial<Pick<ExamResearchPlan, "board" | "edition" | "role">>;

export type FindOfficialSourcesParams = {
  plan: SearchedPlan;
  readPage: ReadPage;
  /** Left out when confirming an upload, whose topic isn't known. */
  topic?: ResearchTopic;
  /** Documents that couldn't be downloaded, which the search looks for on other sites. */
  unreadable?: readonly string[];
  searchTool?: ResearchSearchTool;
  useFallback?: boolean;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
};

/** Picked at runtime: a whole plan also carries fields search never reads. */
function toSearchedFields(plan: SearchedPlan): Required<SearchedPlan> {
  return {
    board: plan.board ?? null,
    country: plan.country,
    edition: plan.edition ?? null,
    name: plan.name,
    officialDomains: plan.officialDomains,
    queries: plan.queries,
    role: plan.role ?? null,
  };
}

function toPlanPrompt({
  plan,
  topic,
  unreadable = [],
}: Pick<FindOfficialSourcesParams, "plan" | "topic" | "unreadable">): string {
  return [
    topic && `TOPIC: ${topic}`,
    `TODAY: ${toIsoDay(new Date())}`,
    unreadable.length > 0 && `UNREADABLE:\n${unreadable.map((url) => `- ${url}`).join("\n")}`,
    `PLAN:\n${JSON.stringify(toSearchedFields(plan), null, 2)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Addresses on sites no search returned are dropped, since the model invented them. */
export async function findOfficialSources({
  analytics,
  model = defaultModel,
  plan,
  readPage,
  reasoning,
  serviceTier,
  searchTool = defaultSearchTool,
  topic,
  unreadable = [],
  useFallback,
}: FindOfficialSourcesParams) {
  const userPrompt = toPlanPrompt({ plan, topic, unreadable });

  const systemPrompt = selectPromptVariants({
    template: promptTemplate,
    variants: {
      exam: topic === "exam",
      guideline: topic === "guideline",
      regulation: topic === "regulation",
      unreadable: unreadable.length > 0,
    },
  });

  const { isSearched, output, provenance, searchCalls, usage } = await runSearchTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: answerSchema(topic),
    searchTool,
    serviceTier,
    systemPrompt,
    task: "find-official-sources",
    tools: { read_page: createReadPageTool(readPage) },
    useFallback,
    userPrompt,
  });

  const answer: Omit<Answer, "board"> & Partial<Pick<Answer, "board">> = output;

  const documents = keepNoticeParts(
    answer.documents
      .filter((document) => isSearched(document.url))
      .map((document) => keepUnnamedEdition(document)),
  );

  return {
    data: { board: answer.board?.trim() || null, documents, searchCalls },
    provenance,
    systemPrompt,
    usage,
    userPrompt,
  };
}
