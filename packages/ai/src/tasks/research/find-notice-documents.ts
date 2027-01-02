import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./find-notice-documents.prompt.md";
import { type ResearchDocument } from "./research-documents";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;
const defaultReasoning: Reasoning = "low";

/** A notice names what it opens in its title and first section, after a page's own menus. */
const START_LENGTH = 4000;

const schema = z.object({ notice: z.number().int().nullable(), others: z.array(z.number().int()) });

/** Numbers of `documents`, from 1: the notice to read, and the documents of another job's notice. */
export type NoticeDocuments = z.infer<typeof schema>;

export type FindNoticeDocumentsParams = {
  analytics?: AiGenerationContext;
  documents: Pick<ResearchDocument, "text" | "title" | "url">[];
  exam: string;
  model?: string;
  reasoning?: Reasoning;
  role: string | null;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

function describeDocument(
  { text, title, url }: FindNoticeDocumentsParams["documents"][number],
  index: number,
): string {
  return [`${index + 1}. ${title}`, url, text?.slice(0, START_LENGTH)].filter(Boolean).join("\n");
}

/** Dropping or keeping the wrong documents reads another job's test, so a contradiction runs again. */
function assertConsistent({ count, notice, others }: NoticeDocuments & { count: number }): void {
  const isNumbered = (number: number) => number >= 1 && number <= count;

  const isConsistent =
    others.every((number) => isNumbered(number) && number !== notice) &&
    (notice === null ? others.length === 0 : isNumbered(notice));

  if (!isConsistent) {
    throw new Error(`Inconsistent notice documents: ${JSON.stringify({ count, notice, others })}`);
  }
}

/** The role can be the learner's own words, so its input isn't `libraryInput`. */
export async function findNoticeDocuments({
  analytics,
  documents,
  exam,
  model = defaultModel,
  reasoning = defaultReasoning,
  role,
  serviceTier,
  useFallback = true,
}: FindNoticeDocumentsParams) {
  const userPrompt = formatUntrustedInput({
    DOCUMENTS: documents.map((document, index) => describeDocument(document, index)).join("\n\n"),
    EXAM: exam,
    ...(role && { ROLE: role }),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    assertUsable: (answer) => assertConsistent({ ...answer, count: documents.length }),
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "find-notice-documents",
    useFallback,
    userPrompt,
  });

  const data: NoticeDocuments = result.output;
  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
