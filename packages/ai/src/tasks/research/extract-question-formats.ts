import { normalizeString } from "@zoonk/utils/string";
import { Output, generateText } from "ai";
import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { numericEntrySchema, optionSelectSchema } from "../items/item-schemas";
import { type BlueprintExtraction } from "./extract-exam-blueprint";
import taskPrompt from "./extract-question-formats.prompt.md";
import { isSameFormat } from "./format-words";
import { partialCreditSchema } from "./partial-credit";
import { type ResearchDocument, toDocumentParts } from "./research-documents";
import { withSharedClockSitting } from "./shared-clock-sections";
import { withWrittenTestSubjects } from "./written-test-subjects";

/**
 * Low reasoning, since it reads after the blueprint reading and adds to the wait. On 4 cases (8 Nov
 * 2026), Luna scored 10.00 at $2.39/1k and Gemini 3.8 Flash 9.85 at $9.88/1k, missing a GRE fact;
 * Haiku 5.5 (9.71) misnamed two GRE formats.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.8-flash"] as const;
const defaultReasoning: Reasoning = "low";

/** A short read: past this, the blueprint reading's own formats stand alone. */
const FORMATS_TIMEOUT_MS = 120_000;

/**
 * Code works out each format's share from every format's count, so the check only ever reads a
 * number its passage states.
 */
const formatCountSchema = z.object({
  per: z.enum(["exam", "paper", "subject", "section"]),
  unit: z.enum(["questions", "percent"]),
  value: z.number(),
});

export type FormatCount = z.infer<typeof formatCountSchema>;

export const questionFormatSchema = z.object({
  /** Null when not stated, and for written, oral and practical formats. */
  count: formatCountSchema.nullable(),
  /** Copied word for word when the count isn't in `passage`; the count's check reads it. */
  countPassage: z.string().nullable(),
  description: z.string(),
  document: z.number().int(),
  entry: numericEntrySchema.nullable(),
  kind: z.enum([
    "multipleChoice",
    "trueFalse",
    "essay",
    "shortAnswer",
    "numeric",
    "oral",
    "practical",
    "other",
  ]),
  /**
   * Copied word for word when the marking isn't in `passage`; the partial credit's check reads it.
   */
  markingPassage: z.string().nullable(),
  options: z.number().int().nullable(),
  partialCredit: partialCreditSchema.nullable(),
  passage: z.string(),
  sections: z.array(z.string()),
  /** Null for one pick. */
  select: optionSelectSchema.nullable(),
});

export type QuestionFormat = z.infer<typeof questionFormatSchema>;

const unscopedFormatSchema = questionFormatSchema.omit({ sections: true });

/** Ties formats only to the exam's own parts, so code compares names that are equal by construction. */
function toSchema(parts: readonly string[]) {
  const [first, ...others] = parts;

  return first === undefined
    ? z.object({ formats: z.array(unscopedFormatSchema) })
    : z.object({
        formats: z.array(
          unscopedFormatSchema.extend({ sections: z.array(z.enum([first, ...others])) }),
        ),
      });
}

function formatParts(parts: readonly string[]): string {
  return parts.length > 0 ? `\nPARTS:\n${parts.map((part) => `- ${part}`).join("\n")}` : "";
}

export type ExtractQuestionFormatsParams = {
  documents: ResearchDocument[];
  exam: string;
  /** The exam's parts from its reading (`listExamParts`); none before it, when no format is tied to a part. */
  parts?: readonly string[];
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/**
 * Takes the lead on formats over the blueprint reading, which drops formats a class's notes announce
 * in passing and runs a practice paper's formats together.
 */
export async function extractQuestionFormats({
  analytics,
  documents,
  exam,
  model = defaultModel,
  parts = [],
  reasoning = defaultReasoning,
  serviceTier,
  useFallback = true,
}: ExtractQuestionFormatsParams) {
  const intro = `EXAM: ${exam}${formatParts(parts)}\nDOCUMENTS: ${documents.length}`;
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });
  const schema = toSchema(parts);

  const systemPrompt = selectPromptVariants({
    template: taskPrompt,
    variants: { parts: parts.length > 0 },
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: [
          { content: [{ text: intro, type: "text" }, ...toDocumentParts(documents)], role: "user" },
        ],
        providerOptions,
        reasoning,
        timeout: { totalMs: FORMATS_TIMEOUT_MS },
      }),
    libraryInput: true,
    systemPrompt,
    task: "extract-question-formats",
  });

  return {
    data: result.output.formats.map((format): QuestionFormat => ({ sections: [], ...format })),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt: intro,
  };
}

function nameKind({
  format,
  read,
}: {
  format: QuestionFormat;
  read: readonly QuestionFormat[];
}): QuestionFormat[] {
  if (format.kind !== "other") {
    return [format];
  }

  const named = read.filter(
    (candidate) => candidate.kind !== "other" && isSameFormat(candidate, format),
  );

  return named.length > 0 ? named : [format];
}

function isSameAnswer(first: QuestionFormat, second: QuestionFormat): boolean {
  return first.kind === second.kind && first.select === second.select;
}

/** Only when each read has one format answered this way, so no format takes another's options. */
function fillFromReading({
  format,
  found,
  read,
}: {
  format: QuestionFormat;
  found: readonly QuestionFormat[];
  read: readonly QuestionFormat[];
}): QuestionFormat {
  const [reading, ...others] = read.filter((other) => isSameAnswer(other, format));
  const isOnly = found.filter((other) => isSameAnswer(other, format)).length === 1;

  return reading && others.length === 0 && isOnly
    ? {
        ...format,
        entry: format.entry ?? reading.entry,
        options: format.options ?? reading.options,
      }
    : format;
}

function isSamePassage(first: QuestionFormat, second: QuestionFormat): boolean {
  const [one, two] = [first, second].map((format) => normalizeString(format.passage));

  return (
    first.document === second.document &&
    Boolean(one && two && (one.includes(two) || two.includes(one)))
  );
}

/**
 * One exam's choice formats share words ("choice", "select"), so a reading's format quoting another
 * passage is the same only when it's answered alike.
 */
function covers({ format, other }: { format: QuestionFormat; other: QuestionFormat }): boolean {
  if (isSameAnswer(other, format) && isSamePassage(other, format)) {
    return true;
  }

  if (!isSameFormat(other, format)) {
    return false;
  }

  return (
    format.kind === "other" ||
    other.kind === "other" ||
    (isSameAnswer(other, format) && (format.options === null || other.options === format.options))
  );
}

/** The reading adds only the formats it alone names and the options or entry left unstated. */
export function mergeQuestionFormats({
  found,
  read,
}: {
  found: readonly QuestionFormat[];
  read: readonly QuestionFormat[];
}): QuestionFormat[] {
  const kept = [...new Set(found.flatMap((format) => nameKind({ format, read })))].map((format) =>
    found.includes(format) ? fillFromReading({ format, found, read }) : format,
  );

  const added = read.filter(
    (format) => !kept.includes(format) && !kept.some((other) => covers({ format, other })),
  );

  return [...kept, ...added];
}

export function applyQuestionFormats({
  extraction,
  found,
}: {
  extraction: BlueprintExtraction;
  found: Parameters<typeof mergeQuestionFormats>[0]["found"];
}): BlueprintExtraction {
  return withWrittenTestSubjects(
    withSharedClockSitting({
      ...extraction,
      formats: mergeQuestionFormats({ found, read: extraction.formats }),
    }),
  );
}
