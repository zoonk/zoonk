import "server-only";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import regionalFormsPrompt from "../_utils/regional-forms.prompt.md";
import promptTemplate from "./grade-essay.prompt.md";

/**
 * The learner waits on the grade, so a fallback must be quick too. On the 108-case eval (25 Nov
 * 2026), Muse Ember at high made all 62 pass/fail calls right at 10 s p50 for $2.98/1k. Gemini
 * 3.8 Flash at low did too in two runs, at 10 s p50 (23 s p95) for $8.75/1k; at high it took
 * 108 s p50 (767 s slowest) for $60/1k. Haiku 5.5 at high made them all at 37 s p50 (82 s p95)
 * for $6.10/1k, and a blind GPT-6.1 Sol read preferred Ember's grading to Haiku's (11 Nov 2026).
 * Gemini 3.5 Flash-Lite and GPT-6 Luna at high scored an off-topic essay instead of giving it the
 * zero it gets.
 * Muse Ember 1.1 matched 1.0's pass/fail calls on 40 cases (9 Dec 2026) but scored further from
 * examiners' marks in the held-out calibration (median error 31.7% against 24.2% on CACD law,
 * 16.0% against 13.0% on Enem; worse on 6 of 7 sources), so 1.0 stays. On today's inputs, three
 * runs a case (9 Dec 2026), Ember and Haiku 5.5 at high made every pass/fail call right (Haiku at
 * 40 s p50) and Luna at high 95.1%.
 */
const defaultModel = "meta/muse-ember";
const defaultReasoning: Reasoning = "high";

const fallbackModels = [
  { model: "google/gemini-3.8-flash", reasoning: "low" },
  "anthropic/claude-haiku-5.5",
] as const;

const NOMINATED_ZERO_KINDS = ["copiedSupport", "identification", "offTopic", "wrongForm"] as const;

const elementSchema = z.object({
  part: z.string().nullable(),
  quote: z.string(),
  row: z.int().nonnegative(),
});

const writingEvidenceSchema = z.object({
  awards: z.array(
    z.object({
      award: z.int().nonnegative(),
      quote: z.string().nullable(),
      row: z.int().nonnegative(),
    }),
  ),
  criteria: z.array(
    z.object({
      comment: z.string(),
      example: z.string().nullable(),
      id: z.string(),
      quote: z.string().nullable(),
    }),
  ),
  elements: z.array(elementSchema),
  errors: z.array(z.object({ correction: z.string(), kind: z.string(), quote: z.string() })),
  limits: z.array(z.object({ limit: z.int().nonnegative(), quote: z.string() })),
  nextStep: z
    .object({
      criterionId: z.string(),
      example: z.string().nullable(),
      quote: z.string().nullable(),
      text: z.string(),
      title: z.string(),
    })
    .nullable(),
  onTopicQuote: z
    .string()
    .nullable()
    .describe(
      "Any exact passage that addresses the theme or its broad subject. Check the whole answer before proposing an off-topic zero. Null if the answer contains no such passage.",
    ),
  zeroKind: z.enum(NOMINATED_ZERO_KINDS).nullable(),
  zeroQuote: z
    .string()
    .nullable()
    .describe(
      "An exact passage supporting the nominated rule. For off topic or wrong form, identify the actual topic or form only when the whole answer qualifies. For identification, quote the explicit self-identification or signature line, excluding case names and placeholders. For copied support, quote a whole copied line or contiguous block verbatim from both the answer and support; code checks how much original writing remains. For blank or insufficient lines leave null, since code checks them directly.",
    ),
});

export type WritingEvidence = z.infer<typeof writingEvidenceSchema>;

export type WritingRow = {
  awards: readonly { count?: number; points: number | null; pointsHigh?: number; text: string }[];
  criterionId: string;
  parts?: readonly { id: string; text: string }[];
  text: string;
};

type WritingEvidenceParams = {
  language: string;
  question: string;
  context: string | null;
  text: string;
  criteria: readonly { id: string; text: string }[];
  rows: readonly WritingRow[];
  limits: readonly { criteria: readonly string[]; max: number; text: string }[];
  conventions: readonly string[];
  zeroing: readonly { kinds?: readonly string[]; maxLines?: number | null; text: string }[];
  keyPoints: readonly string[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

const fullPrompt = `${promptTemplate}\n${regionalFormsPrompt}\n${NEUTRAL_ADDRESS_PROMPT}`;

export function getWritingGrader() {
  return { model: defaultModel, promptVersion: getPromptVersion({ systemPrompt: fullPrompt }) };
}

type NominatedZeroKind = (typeof NOMINATED_ZERO_KINDS)[number];

type AskedEvidence = Omit<
  WritingEvidence,
  "elements" | "limits" | "onTopicQuote" | "zeroKind" | "zeroQuote"
> &
  Partial<Pick<WritingEvidence, "limits" | "onTopicQuote" | "zeroKind" | "zeroQuote">> & {
    elements?: { part?: string | null; quote: string; row: number }[];
  };

function isNominated(kind: string): kind is NominatedZeroKind {
  return NOMINATED_ZERO_KINDS.some((nominated) => nominated === kind);
}

function readSheet(params: WritingEvidenceParams) {
  const counted = params.rows.filter((row) => row.awards.some(({ count }) => (count ?? 0) > 0));

  const zeroing = params.zeroing.filter(({ kinds }) => kinds?.some((kind) => isNominated(kind)));

  const zeroKinds = NOMINATED_ZERO_KINDS.filter((kind) =>
    zeroing.some(({ kinds }) => kinds?.includes(kind)),
  );

  return {
    variants: {
      countedParts: counted.some(({ parts }) => (parts?.length ?? 0) > 0),
      counts: counted.length > 0,
      limits: params.limits.length > 0,
      offTopic: zeroKinds.includes("offTopic"),
      zero: zeroKinds.length > 0,
    },
    zeroKinds,
    zeroing,
  };
}

type Sheet = ReturnType<typeof readSheet>;

function buildEvidenceSchema({ variants, zeroKinds }: Sheet) {
  const [firstKind, ...otherKinds] = zeroKinds;

  return writingEvidenceSchema
    .extend({
      elements: z.array(variants.countedParts ? elementSchema : elementSchema.omit({ part: true })),
      zeroKind: firstKind
        ? z.enum([firstKind, ...otherKinds]).nullable()
        : writingEvidenceSchema.shape.zeroKind,
    })
    .omit({
      ...(!variants.counts && { elements: true }),
      ...(!variants.limits && { limits: true }),
      ...(!variants.offTopic && { onTopicQuote: true }),
      ...(!variants.zero && { zeroKind: true, zeroQuote: true }),
    });
}

function toEvidence({ elements = [], ...asked }: AskedEvidence): WritingEvidence {
  return {
    limits: [],
    onTopicQuote: null,
    zeroKind: null,
    zeroQuote: null,
    ...asked,
    elements: elements.map(({ part = null, quote, row }) => ({ part, quote, row })),
  };
}

function numberRows(rows: readonly WritingRow[]) {
  return rows.map(({ awards, ...row }, index) => ({
    row: index,
    ...row,
    awards: awards.map((award, position) => ({ award: position, ...award })),
  }));
}

export async function gradeWritingEvidence(params: WritingEvidenceParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    useFallback = true,
  } = params;

  const sheet = readSheet(params);
  const systemPrompt = selectPromptVariants({ template: fullPrompt, variants: sheet.variants });

  const prompt = [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language })}`,
    formatUntrustedInput({
      CONTEXT: params.context ?? "",
      CONVENTIONS: JSON.stringify(params.conventions),
      CRITERIA: JSON.stringify(params.criteria),
      ESSAY: params.text,
      KEY_POINTS: JSON.stringify(params.keyPoints),
      ...(sheet.variants.limits && { LIMITS: JSON.stringify(params.limits) }),
      PROMPT: params.question,
      ROWS: JSON.stringify(numberRows(params.rows)),
      ...(sheet.variants.zero && { ZEROING: JSON.stringify(sheet.zeroing) }),
    }),
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier: taskServiceTier("grade-essay"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: buildEvidenceSchema(sheet) }),
        prompt,
        providerOptions,
        reasoning,
      }),
    // Every sheet's variant shares one version, since the calibration behind numeric points pins it.
    systemPrompt: fullPrompt,
    task: "grade-essay",
  });

  return {
    data: toEvidence(result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt: prompt,
  };
}
