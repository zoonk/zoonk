import "server-only";
import { type LanguageModelUsage, Output, generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import {
  type MindMapStructure,
  mindMapStructureSchema,
  normalizeMindMapStructure,
} from "./mind-map-schema";
import promptTemplate from "./mind-map-structure.prompt.md";

/**
 * The mind-map-structure eval (9 Dec 2026, 9 chapters × 2 runs): Haiku 5.5 passed every code check
 * (no name or number a lesson lacks, no lesson left out, labels short enough) on 18 of 18 maps at
 * $1.28 per 1k, p50 9.6s. Luna passed 18 of 18 at $1.59, p50 5.9s, and the judge scored it a little
 * higher (7.97 to 7.74), which alone doesn't switch shared content. Gemini 3.8 Flash passed 18 of
 * 18 at $16.66, p50 16.6s; Gemini 3.5 Flash Lite, at $2.99, drew 4 of 18 maps with three branches.
 * Both fallbacks hold up, so their order stays until a blind read compares them.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["google/gemini-3.8-flash", "openai/gpt-6-luna"] as const;

export type MindMapLesson = {
  canDo: string | null;
  screens: { text: string; title: string | null }[];
  summary: string[];
  title: string;
};

export type MindMapChapter = {
  description: string;
  language: string;
  lessons: MindMapLesson[];
  objectives: string[];
  title: string;
};

/**
 * A shared topic map is written from its title and scope line alone; a personal one also gets the
 * learner's own words as `request`, since it stays theirs.
 */
export type MindMapTopic = {
  language: string;
  request?: string | null;
  scope: string;
  title: string;
};

/** A learner's own material and what they asked of it; the map made from it stays theirs. */
export type MindMapMaterial = { language: string; request: string | null; text: string };

type MindMapSource =
  | { chapter: MindMapChapter }
  | { topic: MindMapTopic }
  | { material: MindMapMaterial };

export type MindMapStructureParams = MindMapSource & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function formatLesson(lesson: MindMapLesson, index: number): string {
  const summary = lesson.summary.map((idea) => `  - ${idea}`).join("\n");

  const screens = lesson.screens
    .map((screen) => `  * ${screen.title ? `${screen.title}: ` : ""}${screen.text}`)
    .join("\n");

  return [
    `LESSON ${index + 1}: ${lesson.title}`,
    `CAN DO: ${lesson.canDo ?? ""}`,
    `SUMMARY:\n${summary}`,
    `SCREENS:\n${screens}`,
  ].join("\n");
}

function buildChapterPrompt(chapter: MindMapChapter): string {
  return [
    `LANGUAGE: ${getPromptLanguageName({ language: chapter.language })}`,
    `CHAPTER: ${chapter.title}`,
    `DESCRIPTION: ${chapter.description}`,
    `OBJECTIVES: ${chapter.objectives.join("; ")}`,
    "",
    ...chapter.lessons.map((lesson, index) => formatLesson(lesson, index)),
  ].join("\n");
}

function buildUserPrompt(source: MindMapSource): string {
  if ("chapter" in source) {
    return buildChapterPrompt(source.chapter);
  }

  if ("topic" in source) {
    const { language, request, scope, title } = source.topic;

    return [
      `LANGUAGE: ${getPromptLanguageName({ language })}`,
      formatUntrustedInput({ SCOPE: scope, TOPIC: title, ...(request && { REQUEST: request }) }),
    ].join("\n\n");
  }

  const { language, request, text } = source.material;

  return [
    `LANGUAGE: ${getPromptLanguageName({ language })}`,
    formatUntrustedInput({ ...(request && { REQUEST: request }), MATERIAL: text }),
  ].join("\n\n");
}

function buildSystemPrompt(source: MindMapSource): string {
  return selectPromptVariants({
    template: promptTemplate,
    variants: {
      chapter: "chapter" in source,
      material: "material" in source,
      topic: "topic" in source,
    },
  });
}

/**
 * It's the map itself for screen readers and when a picture fails its check. Throws when the
 * answer isn't a usable map, so the caller's retry writes it again.
 */
export async function generateMindMapStructure({
  analytics,
  model = defaultModel,
  useFallback = true,
  ...source
}: MindMapStructureParams): Promise<{
  data: MindMapStructure;
  provenance: Awaited<ReturnType<typeof runTaskGeneration>>["provenance"];
  systemPrompt: string;
  usage: LanguageModelUsage;
  userPrompt: string;
}> {
  const systemPrompt = buildSystemPrompt(source);
  const userPrompt = buildUserPrompt(source);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("mind-map-structure"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: mindMapStructureSchema }),
        prompt: userPrompt,
        providerOptions,
      }),
    // A topic's title and scope were read from a learner's words, so only a chapter's lessons are
    // library input.
    libraryInput: "chapter" in source,
    systemPrompt,
    task: "mind-map-structure",
  });

  const structure = normalizeMindMapStructure(result.output);

  if (!structure) {
    throw new Error("The mind map's structure has too few branches or misses a part.");
  }

  return { data: structure, provenance, systemPrompt, usage: result.usage, userPrompt };
}
