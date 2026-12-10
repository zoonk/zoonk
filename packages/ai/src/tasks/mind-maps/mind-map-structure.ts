import "server-only";
import { Output, generateText } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, chooseServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import {
  type MindMapStructure,
  mindMapStructureSchema,
  normalizeMindMapStructure,
} from "./mind-map-schema";
import systemPrompt from "./mind-map-structure.prompt.md";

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

export type MindMapStructureParams = {
  chapter: MindMapChapter;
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

function buildUserPrompt(chapter: MindMapChapter): string {
  return [
    `LANGUAGE: ${getPromptLanguageName({ language: chapter.language })}`,
    `CHAPTER: ${chapter.title}`,
    `DESCRIPTION: ${chapter.description}`,
    `OBJECTIVES: ${chapter.objectives.join("; ")}`,
    "",
    ...chapter.lessons.map((lesson, index) => formatLesson(lesson, index)),
  ].join("\n");
}

/**
 * It's the map itself for screen readers and when a picture fails its check. Throws when the
 * answer isn't a usable map, so the caller's retry writes it again.
 */
export async function generateMindMapStructure({
  analytics,
  chapter,
  model = defaultModel,
  useFallback = true,
}: MindMapStructureParams): Promise<{
  data: MindMapStructure;
  provenance: Awaited<ReturnType<typeof runTaskGeneration>>["provenance"];
  systemPrompt: string;
  userPrompt: string;
}> {
  const userPrompt = buildUserPrompt(chapter);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: chooseServiceTier({ wait: "learner" }),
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
    libraryInput: true,
    systemPrompt,
    task: "mind-map-structure",
  });

  const structure = normalizeMindMapStructure(result.output);

  if (!structure) {
    throw new Error("The mind map's structure has too few branches or misses a part.");
  }

  return { data: structure, provenance, systemPrompt, userPrompt };
}
