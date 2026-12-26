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
 * families, so an outage at one provider doesn't stop lessons. These models also fix drafts and write
 * activities. Neon is Google's: Carbon failed a quarter of its calls (`screen-carbon`, 2 Dec 2026), and
 * Helium explained 3 of 12 answer keys falsely (`helium-keys`, 22 Dec 2026).
 */
export const WRITER_MODELS = [
  "openai/gpt-6.1-terra",
  "anthropic/claude-opus-5.6",
  "google/gemini-4-neon",
] as const;

const [defaultModel, sharedLessonModel] = WRITER_MODELS;

/**
 * A shared lesson spreads Opus's price across its readers: the owner's blind reads picked it over Gemini 4
 * Neon (`neon-low-vs-opus`) and GPT-6.2 Sol (`cost-sol-current-5-dec`), and readers preferred 5.6 to 5.5
 * (`opus-5-6`). A personal lesson takes Terra, which scored close to Opus at an eighth of its cost
 * (8 Nov 2026).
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

const FIND_ERROR_TEMPLATE = "findError";

export function getTemplateVariants(
  screens: readonly LessonWritingContext["spec"]["screens"][number][],
) {
  const has = (template: string) => screens.some((screen) => screen.activityTemplate === template);

  return {
    shortWriting: has(SHORT_WRITING_TEMPLATE),
    sketch: has("sketch"),
    speak: has("speak"),
    spotAiMistake: has(FIND_ERROR_TEMPLATE),
  };
}

function buildSystemPrompt(params: WriteLessonDraftParams): string {
  const rules = selectPromptVariants({
    template: systemPrompt,
    variants: {
      ...getNoviceVariants(params),
      ...getTemplateVariants(params.spec.screens),
      curriculum: Boolean(params.spec.curriculum),
      data: Boolean(params.data?.length),
      exams: (params.exams?.length ?? 0) > 0,
      material: Boolean(params.material),
      noData: !params.data?.length,
      practitioner: Boolean(params.practitioner),
      readersKnow: Boolean(params.readersKnow),
      shortAnswers: Boolean(params.shortAnswers),
      sources: Boolean(params.sources),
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
