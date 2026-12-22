import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type FinishedGeneration, type TaskProvenance } from "../../provenance/task-provenance";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { formatDataBlock } from "../_utils/data-tables-prompt";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import { type VisualFamily } from "../visuals/visual-schema";
import taskPrompt from "./generate-items.prompt.md";
import { withItemRules } from "./item-rules";
import {
  type DrawingRequest,
  GENERATED_ITEM_SCHEMAS,
  type GeneratedItem,
  type ItemFormat,
  type NumericEntry,
  type OptionSelect,
  UNDRAWN_ITEM_SCHEMAS,
  drawingRequestsSchema,
  drawnItemSchemas,
  isDrawnFormat,
  readFirstCall,
} from "./item-schemas";
import { formatItemSetting } from "./item-setting";
import { formatPastQuestions } from "./past-question-lines";
import { formatUsedSituations, getSituationSeed } from "./used-situations";

/**
 * On 28 cases (8 Nov 2026), Terra scored 9.09 (EN 9.22, PT 8.92) at $10.00/1k; Luna (8.71),
 * Haiku 5.5 (8.46) and Flash Lite (7.66) cost less but wrote wrong keys or facts, and Flash Lite
 * reversed a missed-dose instruction. Opus hasn't run the current prompt. Gemini 4 Hydrogen scored
 * 8.79 to Terra's 9.14 at $94.54/1k against $9.77/1k, with 11 of 83 items flagged (18 Nov 2026).
 */
const defaultModel = "openai/gpt-6.1-terra";

/**
 * A mock must be as hard as the board's released questions. On the generate-mock-items eval (4
 * Cebraspe cases blind-mixed with released 2022 items, 20 Nov 2026), Sol 6.2 rated as hard in 11 of
 * 12 runs (+0.08 on a 1-5 scale) at $18.12/1k with 98% of keys reproduced, and the one disputed
 * key was right. Terra rated easier (5 of 12, -0.58) at $8.11/1k. Opus 5.5 (6 of 8, -0.21) and
 * Gemini 4 Hydrogen (6 of 8, 92% of keys) cost $96/1k.
 */
const mockModel = "openai/gpt-6.2-sol";

/**
 * Typed, numeric, essay and spoken items skip the key solve, so their keys reach learners as
 * written: Gemini 3.8 Flash wrote valid items but 24 of its 58 such keys were flagged, against 6 of
 * 29 for Gemini 4 Hydrogen (8.81 to Terra's 9.01, $86 against $11 per 1k). Once each call held one
 * kind of drawing, Anthropic compiled every schema: on 35 cases × 2 runs (10 Dec 2026) Hydrogen
 * scored 8.51 with 30 of 175 items' keys flagged at $107/1k, Sonnet 5.5 8.31 with 40 of 175 at
 * $52/1k and Haiku 5.5 8.02 with 48 of 179 at $3/1k. Gemini is the route off OpenAI: on the same 3 cases, Helium's 9
 * keys and Hydrogen's 9 all held, at $89/1k against $111/1k (22 Dec 2026).
 */
const fallbackModels = ["google/gemini-helium"] as const;

const DEFAULT_COUNT = 4;
const MAX_COUNT = 10;
const DEFAULT_OPTION_COUNT = 4;

export type ItemExamFormat = {
  name: string | null;
  style: string;
  optionCount?: number | null;
  select?: OptionSelect | null;
  entry?: NumericEntry | null;
  /** Real questions allowed to be quoted, which new ones match in difficulty but never copy. */
  pastQuestions?: readonly string[] | null;
  /** The share of a right answer's points each wrong answer takes away (1 when one cancels a right one); a mock writes for it. */
  wrongPenalty?: number | null;
};

function picksSeveral(examFormat: ItemExamFormat | null | undefined): boolean {
  return Boolean(examFormat?.select) && examFormat?.select !== 1;
}

function describeEntry(entry: NumericEntry | null | undefined): string | null {
  if (!entry || entry.kind === "number") {
    return null;
  }

  return entry.kind === "decimals" ? `decimals: ${entry.places ?? 0}` : entry.kind;
}

type ItemPurpose = "practice" | "mock";

/** The questions a first call asked to show with a drawing of one family, written in a second call. */
export type ItemDrawing = { family: VisualFamily; readings: readonly string[] };

export type GenerateItemsParams = {
  practitioner?: boolean;
  skill: { name: string; description: string; example?: string | null };
  format: ItemFormat;
  purpose?: ItemPurpose;
  level: CourseLevel;
  language: string;
  /** The country the skills are set in; null is the language's own. */
  country: string | null;
  /** A language exam's questions practice it. */
  targetLanguage?: string | null;
  count?: number;
  /** Null for general items. */
  field?: string | null;
  examFormat?: ItemExamFormat | null;
  usedSituations?: readonly string[];
  data?: readonly ConfirmedDataTable[];
  /** Passages of the current edition of the guideline the skill rests on, tagged page by page. */
  sources?: string | null;
  drawing?: ItemDrawing | null;
  /** Placement asks a skill's one typical question to tell whether the learner can already do it. */
  typical?: boolean;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** A named exam's mock takes its difficulty from the exam, never from the lesson level. */
function readsLevel({ examFormat, purpose }: GenerateItemsParams): boolean {
  return purpose !== "mock" || !examFormat;
}

function getWrongPenalty({ examFormat, purpose }: GenerateItemsParams): number | null {
  const penalty = examFormat?.wrongPenalty ?? 0;
  return purpose === "mock" && penalty > 0 ? penalty : null;
}

function formatWrongPenalty(params: GenerateItemsParams): string {
  const penalty = getWrongPenalty(params);

  return penalty === null
    ? ""
    : `\n    WRONG_ANSWER_COST: ${Math.round(penalty * 100)}% of a right answer's points`;
}

function formatDrawing(drawing: ItemDrawing | null | undefined): string {
  if (!drawing) {
    return "";
  }

  const readings = drawing.readings.map((reading) => `\n    - ${reading}`).join("");
  return `\n    DRAWING: ${drawing.family}\n    READINGS:${readings}`;
}

function getCount({ count, drawing }: GenerateItemsParams): number {
  return Math.min(drawing?.readings.length ?? count ?? DEFAULT_COUNT, MAX_COUNT);
}

function buildUserPrompt(params: GenerateItemsParams): string {
  const { examFormat, field, format, skill, usedSituations } = params;
  const seed = `${getSituationSeed([{ name: skill.name, usedSituations }])}:${format}`;
  const count = getCount(params);

  const optionCount =
    format === "multipleChoice"
      ? `\n    OPTION_COUNT: ${examFormat?.optionCount ?? DEFAULT_OPTION_COUNT}`
      : "";

  const select =
    format === "multipleChoice" && picksSeveral(examFormat)
      ? `\n    SELECT: ${examFormat?.select}`
      : "";

  const entry = format === "numeric" ? describeEntry(examFormat?.entry) : null;
  const entryLine = entry ? `\n    ENTRY: ${entry}` : "";
  const fieldLine = field ? `\n    FIELD: ${field}` : "";
  const levelLine = readsLevel(params) ? `\n    LEVEL: ${params.level}` : "";

  return `
    FORMAT: ${format}
    COUNT: ${count}${formatDrawing(params.drawing)}${optionCount}${select}${entryLine}${levelLine}
    LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}
${formatItemSetting({ country: params.country, language: params.language, seed, targetLanguage: params.targetLanguage })}
    SKILL: ${skill.name}
    SKILL_DESCRIPTION: ${skill.description}
    SKILL_EXAMPLE: ${skill.example ?? "none"}${fieldLine}
    EXAM: ${examFormat?.name ?? "none"}
    EXAM_STYLE: ${examFormat?.style ?? "none"}${formatWrongPenalty(params)}${formatPastQuestions(examFormat)}${formatUsedSituations({ indent: "    ", situations: usedSituations })}
${formatDataBlock(params.data)}${formatLessonDocuments({ sources: params.sources ?? undefined })}`;
}

type WrittenItems = { items: GeneratedItem[]; requests: DrawingRequest[] };

type ItemsCall = {
  call: {
    instructions: string;
    model: string;
    prompt: string;
    providerOptions: ReturnType<typeof buildProviderOptions>;
    reasoning: Reasoning | undefined;
  };
  params: GenerateItemsParams;
  run: <TGeneration extends FinishedGeneration>(
    generate: () => Promise<TGeneration>,
  ) => Promise<{ provenance: TaskProvenance; result: TGeneration }>;
};

/** One call: a format without drawings, a first call with requests, or a drawing's second call. */
async function writeFormat({ call, params, run }: ItemsCall) {
  const { data, drawing, format } = params;

  if (!isDrawnFormat(format)) {
    const schema = z.object({ items: z.array(GENERATED_ITEM_SCHEMAS[format]) });

    const { provenance, result } = await run(() =>
      generateText({ ...call, output: Output.object({ schema }) }),
    );

    const written: WrittenItems = { items: result.output.items, requests: [] };
    return { data: written, provenance, usage: result.usage };
  }

  if (drawing) {
    const schemas = drawnItemSchemas({ data: Boolean(data?.length), family: drawing.family });
    const schema = z.object({ items: z.array(schemas[format]) });

    const { provenance, result } = await run(() =>
      generateText({ ...call, output: Output.object({ schema }) }),
    );

    const items: GeneratedItem[] = result.output.items.map((item) => ({ ...item, image: null }));
    const written: WrittenItems = { items, requests: [] };
    return { data: written, provenance, usage: result.usage };
  }

  // The writer picks the questions that need a drawing before it writes the others.
  const schema = z.object({
    drawings: drawingRequestsSchema,
    items: z.array(UNDRAWN_ITEM_SCHEMAS[format]),
  });

  const { provenance, result } = await run(() =>
    generateText({ ...call, output: Output.object({ schema }) }),
  );

  return { data: readFirstCall(result.output), provenance, usage: result.usage };
}

/**
 * Callers run the item checks in `@zoonk/core` before storing. A first call's `requests` are
 * questions it asked to show with a drawing: the caller writes them with `drawing`, one call per
 * family (`groupDrawingRequests`).
 */
export async function generateItems(params: GenerateItemsParams) {
  const {
    analytics,
    format,
    model = params.purpose === "mock" ? mockModel : defaultModel,
    reasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const userPrompt = buildUserPrompt(params);

  const mock = params.purpose === "mock";
  const usedSituations = Boolean(params.usedSituations?.length);

  const instructions = selectPromptVariants({
    template: taskPrompt,
    variants: {
      drawing: Boolean(params.drawing),
      mock,
      practice: !mock,
      practitioner: Boolean(params.practitioner),
      typical: Boolean(params.typical),
      usedSituations,
      wrongPenalty: getWrongPenalty(params) !== null,
    },
  });

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.language,
    learnerRegion: params.country,
    targetLanguage: params.targetLanguage ?? undefined,
    template: withItemRules(instructions, {
      data: Boolean(params.data?.length),
      drawing: params.drawing?.family,
      field: Boolean(params.field),
      formats: [format],
      language: params.language,
      languageGoal: Boolean(params.targetLanguage),
      mock,
      numericEntry: format === "numeric" && describeEntry(params.examFormat?.entry) !== null,
      severalPicks: format === "multipleChoice" && picksSeveral(params.examFormat),
      sources: Boolean(params.sources),
      usedSituations,
    }),
  });

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { data, provenance, usage } = await writeFormat({
    call: { instructions: systemPrompt, model, prompt: userPrompt, providerOptions, reasoning },
    params,
    run: (generate) =>
      runTaskGeneration({
        analytics,
        generate,
        libraryInput: !mock,
        systemPrompt,
        task: "generate-items",
      }),
  });

  return { data, provenance, systemPrompt, usage, userPrompt };
}
