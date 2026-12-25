import "server-only";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import regionalFormsPrompt from "../_utils/regional-forms.prompt.md";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./grade-essay.prompt.md";

/**
 * The learner waits on the grade, so a fallback must be quick too: on the 16 `grade-essay` cases
 * where the grade decides a pass, Muse Ember at high was right in all 51 runs at 10 s p50, and
 * Gemini 3.8 Flash at low in 17 of 18 (25 Nov 2026). Ember stays on 1.0, since 1.1 scored further
 * from examiners' marks (9 Dec 2026).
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

const schemaVersion = getPromptVersion({
  systemPrompt: JSON.stringify(z.toJSONSchema(writingEvidenceSchema)),
});

export function getWritingGrader() {
  return {
    model: defaultModel,
    promptVersion: getPromptVersion({ systemPrompt: fullPrompt, version: schemaVersion }),
  };
}

type NominatedZeroKind = (typeof NOMINATED_ZERO_KINDS)[number];

type AskedEvidence = Omit<WritingEvidence, "elements" | "limits" | "zeroKind" | "zeroQuote"> &
  Partial<Pick<WritingEvidence, "limits" | "zeroKind" | "zeroQuote">> & {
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
      ...(!variants.zero && { zeroKind: true, zeroQuote: true }),
    });
}

function toEvidence({ elements = [], ...asked }: AskedEvidence): WritingEvidence {
  return {
    limits: [],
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

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    // Every sheet's variant shares one version, since the calibration behind numeric points pins it.
    promptVersion: schemaVersion,
    reasoning,
    schema: buildEvidenceSchema(sheet),
    serviceTier: taskServiceTier("grade-essay"),
    systemPrompt,
    task: "grade-essay",
    useFallback,
    userPrompt: prompt,
    versionedPrompt: fullPrompt,
  });

  return {
    data: toEvidence(result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt: prompt,
  };
}
