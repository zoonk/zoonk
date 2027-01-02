import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { formatDataBlock } from "../_utils/data-tables-prompt";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type ObjectTaskInput, runObjectTask } from "../_utils/run-object-task";
import { type ContentStage, fillStageRules } from "../_utils/stage";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import { type VisualFamily } from "../visuals/visual-schema";
import taskPrompt from "./generate-items.prompt.md";
import testTaskPrompt from "./generate-test-tasks.prompt.md";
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
import { type ItemOfficialText, formatOfficialText } from "./official-text";
import { formatPastQuestions } from "./past-question-lines";
import { formatUsedSituations, getSituationSeed } from "./used-situations";

/**
 * In the `generate-items` eval, Terra scored highest, and the cheaper Luna, Haiku 5.5 and Flash
 * Lite wrote wrong keys or facts. Gemini 4 Hydrogen scored lower at many times the price.
 */
const defaultModel = "openai/gpt-6.1-terra";

/**
 * A mock must be as hard as the board's released questions: in the `generate-mock-items` eval, Sol
 * rated as hard as them in nearly every run and Terra in fewer than half. A Review's short exam
 * questions use it too: a blind reader preferred its sets to Terra's.
 */
const examModel = "openai/gpt-6.2-sol";

/**
 * Typed, numeric, essay and spoken items skip the key solve, so their keys reach learners as
 * written. In the `generate-items` eval, Gemini Helium's keys all held for less than Hydrogen's,
 * and Gemini 3.8 Flash, Sonnet 5.5 and Haiku 5.5 had more keys flagged than Hydrogen.
 */
const fallbackModels = ["google/gemini-helium"] as const;

const DEFAULT_COUNT = 4;
const MAX_COUNT = 12;
const DEFAULT_OPTION_COUNT = 4;
/** What a child of 8 to 10 weighs at once. */
const CHILDREN_OPTION_COUNT = 3;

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

/** A `review` of an exam asks its kind of question in about a minute; a mock asks it at full length. */
type ItemPurpose = "practice" | "mock" | "review";

/** The questions a first call asked to show with a drawing of one family, written in a second call. */
export type ItemDrawing = { family: VisualFamily; readings: readonly string[] };

export type GenerateItemsParams = ItemOfficialText & {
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
  drawing?: ItemDrawing | null;
  /** The age of a school's students. Null for those old enough to read what adults do. */
  stage?: ContentStage | null;
  /** Nothing to see beside the words, for multiple choice alone. */
  textOnly?: boolean;
  /** Placement asks a skill's one typical question to tell whether the learner can already do it. */
  typical?: boolean;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** A named exam's mock takes its difficulty from the exam, never from the lesson level. */
function readsLevel({ examFormat, purpose }: PromptInput): boolean {
  return purpose !== "mock" || !examFormat;
}

function getWrongPenalty({ examFormat, purpose }: PromptInput): number | null {
  const penalty = examFormat?.wrongPenalty ?? 0;
  return purpose === "mock" && penalty > 0 ? penalty : null;
}

function formatWrongPenalty(params: PromptInput): string {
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

function getCount({ count, drawing }: PromptInput): number {
  return Math.min(drawing?.readings.length ?? count ?? DEFAULT_COUNT, MAX_COUNT);
}

type PromptInput = Omit<GenerateItemsParams, "format"> & { format: ItemFormat | "testTask" };

function getOptionCount({ examFormat, stage }: PromptInput): number {
  const usual = stage === "children" ? CHILDREN_OPTION_COUNT : DEFAULT_OPTION_COUNT;
  return examFormat?.optionCount ?? usual;
}

function buildUserPrompt(params: PromptInput): string {
  const { examFormat, field, format, skill, usedSituations } = params;
  const seed = `${getSituationSeed([{ name: skill.name, usedSituations }])}:${format}`;
  const count = getCount(params);

  const optionCount =
    format === "multipleChoice" ? `\n    OPTION_COUNT: ${getOptionCount(params)}` : "";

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
${formatItemSetting({ country: params.country, language: params.language, seed, stage: params.stage, targetLanguage: params.targetLanguage })}
    SKILL: ${skill.name}
    SKILL_DESCRIPTION: ${skill.description}
    SKILL_EXAMPLE: ${skill.example ?? "none"}${fieldLine}
    EXAM: ${examFormat?.name ?? "none"}
    EXAM_STYLE: ${examFormat?.style ?? "none"}${formatWrongPenalty(params)}${formatPastQuestions(examFormat)}${formatUsedSituations({ indent: "    ", situations: usedSituations })}
${formatDataBlock(params.data)}${formatOfficialText(params)}`;
}

type WrittenItems = { items: GeneratedItem[]; requests: DrawingRequest[] };

const textOnlySchema = z.object({
  items: z.array(UNDRAWN_ITEM_SCHEMAS.multipleChoice.omit({ image: true })),
});

type ItemsCall = { call: Omit<ObjectTaskInput<unknown>, "schema">; params: GenerateItemsParams };

/** One call: a format without drawings, a first call with requests, or a drawing's second call. */
async function writeFormat({ call, params }: ItemsCall) {
  const { data, drawing, format } = params;

  if (!isDrawnFormat(format)) {
    const schema = z.object({ items: z.array(GENERATED_ITEM_SCHEMAS[format]) });

    const { provenance, result } = await runObjectTask({ ...call, schema });

    const written: WrittenItems = { items: result.output.items, requests: [] };
    return { data: written, provenance, usage: result.usage };
  }

  if (params.textOnly) {
    const { provenance, result } = await runObjectTask({ ...call, schema: textOnlySchema });

    const written: WrittenItems = {
      items: result.output.items.map((item) => ({ ...item, image: null, visual: null })),
      requests: [],
    };

    return { data: written, provenance, usage: result.usage };
  }

  if (drawing) {
    const schemas = drawnItemSchemas({ data: Boolean(data?.length), family: drawing.family });
    const schema = z.object({ items: z.array(schemas[format]) });

    const { provenance, result } = await runObjectTask({ ...call, schema });

    const items: GeneratedItem[] = result.output.items.map((item) => ({ ...item, image: null }));
    const written: WrittenItems = { items, requests: [] };
    return { data: written, provenance, usage: result.usage };
  }

  // The writer picks the questions that need a drawing before it writes the others.
  const schema = z.object({
    drawings: drawingRequestsSchema,
    items: z.array(UNDRAWN_ITEM_SCHEMAS[format]),
  });

  const { provenance, result } = await runObjectTask({ ...call, schema });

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
    model = params.purpose === "mock" || params.purpose === "review" ? examModel : defaultModel,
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
      stage: Boolean(params.stage),
      typical: Boolean(params.typical),
      usedSituations,
      wrongPenalty: getWrongPenalty(params) !== null,
    },
  });

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.language,
    learnerRegion: params.country,
    targetLanguage: params.targetLanguage ?? undefined,
    template: fillStageRules({
      stage: params.stage,
      template: withItemRules(instructions, {
        data: Boolean(params.data?.length),
        drawing: params.drawing?.family,
        field: Boolean(params.field),
        formats: [format],
        language: params.language,
        languageGoal: Boolean(params.targetLanguage),
        mock,
        numericEntry: format === "numeric" && describeEntry(params.examFormat?.entry) !== null,
        oneMinute: params.purpose === "review" && Boolean(params.examFormat),
        ...(params.textOnly && { pictures: false }),
        severalPicks: format === "multipleChoice" && picksSeveral(params.examFormat),
        sources: Boolean(params.sources),
        unreadLaws: Boolean(params.unreadLaws?.length),
        usedSituations,
      }),
    }),
  });

  const { data, provenance, usage } = await writeFormat({
    call: {
      analytics,
      fallbackModels,
      libraryInput: !mock,
      model,
      reasoning,
      serviceTier,
      systemPrompt,
      task: "generate-items",
      useFallback,
      userPrompt,
    },
    params,
  });

  return { data, provenance, systemPrompt, usage, userPrompt };
}

const testTaskSchema = z.object({
  items: z.array(
    z.union([
      UNDRAWN_ITEM_SCHEMAS.typed.omit({ image: true }),
      GENERATED_ITEM_SCHEMAS.numeric,
      GENERATED_ITEM_SCHEMAS.order,
      GENERATED_ITEM_SCHEMAS.matchPairs,
    ]),
  ),
});

export async function generateTestTasks(params: Omit<GenerateItemsParams, "format">) {
  const { language, analytics } = params;

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    learnerRegion: params.country,
    template: withItemRules(testTaskPrompt, {
      field: false,
      formats: ["typed", "numeric", "order", "matchPairs"],
      language,
      languageGoal: false,
      mock: true,
      pictures: false,
      sources: Boolean(params.sources),
      unreadLaws: Boolean(params.unreadLaws?.length),
      usedSituations: Boolean(params.usedSituations?.length),
    }),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: false,
    model: examModel,
    schema: testTaskSchema,
    serviceTier: params.serviceTier,
    systemPrompt,
    task: "generate-items",
    useFallback: params.useFallback ?? true,
    userPrompt: buildUserPrompt({ ...params, format: "testTask" }),
  });

  const items = result.output.items.map((item) =>
    item.format === "typed" ? { ...item, image: null, visual: null } : item,
  );

  return { items, provenance };
}
