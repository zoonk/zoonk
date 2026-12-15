import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import {
  MAX_CHECK_OPTIONS,
  MIN_OPTIONS,
  WRITTEN_SCREEN_SCHEMAS,
} from "../lesson-writer/written-lesson-schema";
import { NO_INSTALL_TOOL_KEY } from "./step-variant-key";
import noInstallPrompt from "./step-variant-no-install.prompt.md";
import toolPrompt from "./step-variant-tool.prompt.md";
import basePrompt from "./step-variant.prompt.md";

/**
 * At low reasoning on 8 cases (11 Nov 2026), Luna scored 8.91 (EN 9.04, PT 8.79) at 3.8 s p50 for
 * $0.25/1k, Muse Ember 8.99 at 2.2 s for $0.54/1k and Gemini 3.8 Flash 8.76 at 4.0 s for $1.62/1k.
 * A blind read split Ember and Flash 2 to 2 with 4 ties, so Ember falls back first at a third of
 * Flash's cost. Terra's 30 Oct outputs on 4 of those cases scored 9.38 at $2.04/1k, too small a
 * lead for eight times Luna's cost.
 * Muse Ember 1.1 replaced 1.0 on 9 Dec 2026: at low reasoning, 8.20 against 8.08 on 8 cases at
 * 3.3 s against 5.1 s p50 for $0.48 against $0.64/1k at list price.
 * On the same cases run twice (9 Dec 2026), the judge scored Terra 8.54, Gemini 3.8 Flash 8.39 and
 * Luna 8.00 at low, every output valid, and Muse Ember 1.1 8.63 at its own default reasoning;
 * Haiku 5.5 at low scored 6.71.
 * Muse Ember 1.1 at low replaced Luna on 10 Dec 2026: read blind on the same 8 cases, the owner
 * picked Ember in 6 and called 2 even, finding Luna's shorter steps harder to follow; readers from
 * both families also leaned Ember (31 to 18), with 8 weighted major problems against Luna's 19,
 * at 3.3 s against 2.8 s p50 for $0.48 against $0.30/1k.
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "low";

const fallbackModels = [
  "openai/gpt-6-luna",
  "google/gemini-3.8-flash",
  "openai/gpt-6.1-terra",
] as const;

const toolSystemPrompt = `${basePrompt}\n${toolPrompt}`;
const noInstallSystemPrompt = `${basePrompt}\n${noInstallPrompt}`;

export const VARIANT_SCREEN_KINDS = ["explanation", "workedExample", "check"] as const;
type VariantScreenKind = (typeof VARIANT_SCREEN_KINDS)[number];

const LEFT_TO_CODE = { image: true, visual: true } as const;
const { check, explanation, workedExample } = WRITTEN_SCREEN_SCHEMAS;
const checkOptions = check.shape.options;

/**
 * A version rewrites only the words: core keeps the original screen's drawing and shows a version
 * without a picture. With all six kinds of drawing, Claude Sonnet 5.5 refused the schema as a
 * grammar too large to compile.
 */
const VARIANT_SCHEMAS = {
  check: check.omit(LEFT_TO_CODE).extend({
    options: z
      .array(checkOptions.element.omit({ picture: true }))
      .min(MIN_OPTIONS)
      .max(MAX_CHECK_OPTIONS),
  }),
  explanation: explanation.omit({ ...LEFT_TO_CODE, everydayExample: true, explore: true }),
  workedExample: workedExample.omit(LEFT_TO_CODE),
} satisfies Record<VariantScreenKind, z.ZodType>;

export type WrittenVariant = z.infer<(typeof VARIANT_SCHEMAS)[VariantScreenKind]>;

export type GenerateStepVariantParams = {
  /** The tool as the model reads it, or `NO_INSTALL_TOOL_KEY`. */
  key: string;
  screen: { kind: VariantScreenKind; content: unknown };
  lessonTitle: string;
  level: CourseLevel;
  language: string;
  problems?: string[];
  /** The country the screen's lesson is set in; null is the language's own. */
  country: string | null;
  /** A language lesson's: its examples happen where this language is spoken. */
  targetLanguage?: string | null;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function isNoInstall(params: GenerateStepVariantParams): boolean {
  return params.key === NO_INSTALL_TOOL_KEY;
}

function formatTool(params: GenerateStepVariantParams): string {
  return isNoInstall(params) ? "" : `\n${formatUntrustedInput({ KEY: params.key })}\n`;
}

function buildUserPrompt(params: GenerateStepVariantParams): string {
  return `
    SCREEN_KIND: ${params.screen.kind}
    LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}
${formatLocalContext({ country: params.country, language: params.language, targetLanguage: params.targetLanguage })}
    LEVEL: ${params.level}
    LESSON_TITLE: ${params.lessonTitle}
    SCREEN: ${JSON.stringify(params.screen.content)}
    PROBLEMS_TO_AVOID: ${JSON.stringify(params.problems ?? [])}
${formatTool(params)}  `;
}

/** In the lesson writer's shape, so core converts and validates it with the same code. */
export async function generateStepVariant(params: GenerateStepVariantParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    useFallback = true,
  } = params;

  const userPrompt = buildUserPrompt(params);

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.language,
    targetLanguage: params.targetLanguage ?? undefined,
    template: isNoInstall(params) ? noInstallSystemPrompt : toolSystemPrompt,
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("step-variant"),
    useFallback,
  });

  const schema: z.ZodType<WrittenVariant> = VARIANT_SCHEMAS[params.screen.kind];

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
    libraryInput: true,
    systemPrompt,
    task: "step-variant",
  });

  const data: WrittenVariant = result.output;

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
