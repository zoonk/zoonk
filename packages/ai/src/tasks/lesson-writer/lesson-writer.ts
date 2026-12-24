import "server-only";
import { generateText } from "ai";
import { schemaInPrompt } from "../../_utils/schema-in-prompt";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import {
  type CallReuse,
  type Reasoning,
  type ServedSpeed,
  type ServiceTier,
  buildProviderOptions,
} from "../../provider-options";
import { getNoviceVariants } from "../_utils/novice-rules";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { fillCharacterTargets } from "../_utils/screen-length";
import { fillStageRules } from "../_utils/stage";
import { SHORT_WRITING_TEMPLATE } from "../lesson-spec/practice-gap";
import activityRules from "./activity.prompt.md";
import {
  type LessonProblem,
  type LessonWritingContext,
  formatLessonPlan,
  formatLessonProblems,
} from "./format-lesson-plan";
import formattingRules from "./formatting.prompt.md";
import { normalizeLessonMap } from "./lesson-map";
import rulesTemplate from "./lesson-writer.prompt.md";
import voiceRules from "./voice.prompt.md";
import { fitWrittenBounds } from "./written-lesson-bounds";
import {
  type WrittenLesson,
  type WrittenLessonScope,
  writtenLessonSchemaOf,
} from "./written-lesson-schema";

const systemPrompt = rulesTemplate
  .replace("{{VOICE}}", () => voiceRules.trimEnd())
  .replace("{{ACTIVITY}}", () => activityRules.trimEnd())
  .replace("{{FORMATTING}}", () => formattingRules.trimEnd());

/**
 * `getLessonWriterModel` picks the first writer; each model falls back to the others, all from other
 * families, so an outage at one provider doesn't stop lessons. These models also fix drafts and
 * write activities. On 10 lessons, 2 runs each (2 Dec 2026, `screen-*` comparisons), Gemini 4
 * Neon wrote all 20 at $394/1k (200 s p50, 253 s p95) with 10 first drafts passing the code
 * checks, to Opus's 12 at $229/1k and Terra's 15 at $24/1k, and fixed all 12 lesson-fix runs. On
 * lesson activities (4 cases x 2 runs, 3 Dec 2026), Neon scored 8.58 to Opus's 8.29 at $172/1k
 * against $82/1k (130 s p95). Gemini 4
 * Carbon failed 5 of 20 calls at $426/1k (658 s p95). Ergo 1.0 passed 14 at $56/1k but
 * changed correct content or kept a false claim on both real fixes. At low reasoning, Neon passed
 * 14 at $117/1k (75 s p95), but the gateway can't run it apart from the chain's level without
 * fixing Terra's and Opus's. On 4 lessons (11 Nov 2026), Fable scored 8.53 to Opus's 8.63 at
 * $704/1k against $155/1k, and a blind read preferred Opus 2 to 1. Gemini Helium passed all 6
 * fixes and wrote at $258/1k (54 s p50), but 3 of its 12 answer keys explained something false on 4
 * lessons (22 Dec 2026).
 */
export const WRITER_MODELS = [
  "openai/gpt-6.1-terra",
  "anthropic/claude-opus-5.6",
  "google/gemini-4-neon",
] as const;

const [defaultModel, sharedLessonModel] = WRITER_MODELS;

/**
 * Shared: on 15 lessons (8 Nov 2026), blind cross-family judges scored Opus 8.36 (EN 8.32, PT 8.41)
 * and Sonnet 8.06 (EN 7.93) at $179/1k against $125/1k, which a shared lesson spreads across its
 * readers. Personal: Terra scored 8.25 (EN 8.29, PT 8.20) at $21/1k; a blind Gemini judge rated
 * Haiku 5.5 at high reasoning ($14/1k) about the same, but Terra led accuracy 9.20 to 8.27. On 10
 * lessons, 2 runs each (2 Dec 2026), Ergo 1.0 cost $56/1k to Terra's $24/1k and 4 of its runs had
 * a wrong fact in a check (one with no correct option) to Terra's 1, so it can't win a personal
 * lesson. On those lessons (`neon-low-vs-opus`), Gemini 4 Neon at low reasoning cost $117/1k to
 * Opus's $229/1k with 31 weighted problems to 35 and about even accuracy, but both reader families
 * found Opus more engaging (40 to 10), and the owner's blind read of the 8 unresolved cases picked
 * Opus in 5, Neon in none and tied 3, mostly for clearer language, so Opus keeps writing.
 * On 18 shared lessons (18 Nov 2026), a blind Gemini judge tied GPT-6.2 Sol with Opus (+0.05 for
 * Opus, ±0.33; Opus more engaging, Sol better checks) at $41/1k against $201/1k and half the wait,
 * but a Sol-written lesson is reviewed by Opus, which caught 2 of the 6 errors Astra caught, so
 * Opus keeps writing. On 4 lessons x 2 runs (5 Dec 2026, `cost-sol-current-5-dec`) Astra caught
 * the keys planted in Sol's drafts as it did in Opus's, and Sol with Astra's review cost $104
 * against $371 per 1k delivered lessons with 3 weighted major problems to 12, but every reader
 * family preferred Opus on one lesson, and the owner's blind read picked Opus on 2, Sol on none
 * and tied 2, so Opus still writes. Gemini 4 Hydrogen scored 8.08 to Terra's 8.29 at $150/1k
 * against $25/1k. Opus 5.6 replaced 5.5 (22 Dec 2026, `opus-5-6`): on 6 lessons, readers from both
 * families preferred it on 5 and 5.5 on 1, at $232/1k against $253/1k and 42 s p50 against 47 s.
 */
export function getLessonWriterModel({ reuse }: { reuse: CallReuse }): string {
  return reuse === "personal" ? defaultModel : sharedLessonModel;
}

export type WriteLessonDraftParams = LessonWritingContext & {
  /** So the new draft doesn't repeat what held earlier ones back. */
  heldBackProblems?: readonly LessonProblem[];
  model?: string;
  serviceTier?: ServiceTier;
  speed?: ServedSpeed;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

export const FIND_ERROR_TEMPLATE = "findError";

function buildSystemPrompt(params: WriteLessonDraftParams): string {
  const rules = selectPromptVariants({
    template: systemPrompt,
    variants: {
      ...getNoviceVariants(params),
      curriculum: Boolean(params.spec.curriculum),
      data: Boolean(params.data?.length),
      exams: (params.exams?.length ?? 0) > 0,
      material: Boolean(params.material),
      noData: !params.data?.length,
      practitioner: Boolean(params.practitioner),
      readersKnow: Boolean(params.readersKnow),
      shortAnswers: Boolean(params.shortAnswers),
      shortWriting: params.spec.screens.some(
        (screen) => screen.activityTemplate === SHORT_WRITING_TEMPLATE,
      ),
      sketch: params.spec.screens.some((screen) => screen.activityTemplate === "sketch"),
      sources: Boolean(params.sources),
      speak: params.spec.screens.some((screen) => screen.activityTemplate === "speak"),
      spotAiMistake: params.spec.screens.some(
        (screen) => screen.activityTemplate === FIND_ERROR_TEMPLATE,
      ),
      stage: Boolean(params.stage),
      team: Boolean(params.team),
      usedSituations: Boolean(params.usedSituations?.length),
      writesTemplate: true,
    },
  });

  return fillCharacterTargets({
    language: params.language,
    stage: params.stage,
    template: fillStageRules({ stage: params.stage, template: rules }),
  });
}

function formatWriterPrompt(params: WriteLessonDraftParams): string {
  const plan = formatLessonPlan(params);
  const problems = params.heldBackProblems ?? [];

  if (problems.length === 0) {
    return plan;
  }

  return `${plan}
HELD_BACK_DRAFTS:
Earlier drafts of this lesson were held back for these problems (screen numbers refer to the draft that had them). Write a new draft that has none of them. When a problem says a fact is wrong and a brief or its \`Visual\` states that fact, the brief is wrong: write the corrected fact instead, in everyday words when its term isn't one the lesson teaches.
${formatLessonProblems(problems)}
`;
}

/** Both already pick prompt variants, so this adds no new system prompt to cache. */
export function getWrittenLessonScope(params: LessonWritingContext): WrittenLessonScope {
  return { data: Boolean(params.data?.length), shortAnswers: Boolean(params.shortAnswers) };
}

/** Callers run the lesson checks in `@zoonk/core` and send what fails to `fixLessonDraft`. */
export async function writeLessonDraft(params: WriteLessonDraftParams) {
  const { analytics, model = defaultModel, reasoning, serviceTier, speed } = params;
  const { useFallback = true } = params;

  const lessonOutput = schemaInPrompt(writtenLessonSchemaOf(getWrittenLessonScope(params)), {
    repair: fitWrittenBounds,
  });

  const instructions = `${buildSystemPrompt(params)}\n\n${lessonOutput.outputRules}`;
  const userPrompt = formatWriterPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels: WRITER_MODELS,
    model,
    serviceTier,
    speed,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions,
        model,
        output: lessonOutput.output,
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: !params.lens?.length,
    systemPrompt: instructions,
    task: "lesson-writer",
  });

  const data: WrittenLesson = {
    ...result.output,
    summary: normalizeLessonMap(result.output.summary),
  };

  return { data, provenance, systemPrompt: instructions, usage: result.usage, userPrompt };
}
