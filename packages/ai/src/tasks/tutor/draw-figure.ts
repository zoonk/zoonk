import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { Output, generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./draw-figure.prompt.md";

/**
 * On the draw-figure eval (18 Dec 2026, 4 cases x 2 runs, through the lessons' validator with one
 * repair try), GPT-6 Luna and Terra passed all 8 with the screen's numbers, Luna at $3/1k to
 * Terra's $25/1k. Gemini 3.8 Flash passed 6 ($63/1k); Haiku 5.5 wrote no JSON on 2.
 */
const DRAW_FIGURE_MODEL = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

export type DrawFigureTemplate = {
  description: string;
  id: string;
  /** The JSON Schema of the template's fields. */
  schema: string;
};

type DrawFigureInput = {
  language: string;
  lessonTitle: string | null;
  /** The lesson screen the figure draws again, or the one the learner asked from. */
  screen: { text: string; title: string | null } | null;
  /** What to draw, in the buddy's words; null draws the screen itself. */
  brief: string | null;
  /** The decision the screen comes before, which the figure must leave open. */
  decisionAhead?: string | null;
  /** Only public Library text reaches the model: no brief and a public screen. */
  libraryInput: boolean;
  template: DrawFigureTemplate;
  /** What the validator found in an earlier try, which `earlier` holds. */
  problems?: readonly { message: string; path: string }[];
  earlier?: unknown;
};

export type DrawFigureParams = DrawFigureInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function buildUserPrompt(input: DrawFigureInput): string {
  const { brief, decisionAhead, earlier, lessonTitle, problems = [], screen, template } = input;

  const retry =
    problems.length > 0
      ? `\n\nEARLIER_TRY:\n${JSON.stringify(earlier)}\n\nPROBLEMS:\n${problems.map((problem) => `- ${problem.path || "(fields)"}: ${problem.message}`).join("\n")}`
      : "";

  return `APP_LANGUAGE: ${getPromptLanguageName({ language: input.language })}

TEMPLATE: ${template.id}
${template.description}

TEMPLATE_SCHEMA: ${template.schema}

${formatUntrustedInput({
  BRIEF: brief ?? "",
  DECISION_AHEAD: decisionAhead ?? "",
  LESSON: lessonTitle ?? "",
  SCREEN: screen ? [screen.title, screen.text].filter(Boolean).join("\n\n") : "",
})}

Answer with one JSON object, {"fields": {...}}, the template's fields and nothing else.${retry}`;
}

/**
 * Fills one activity template's fields for a figure; core picks the template and checks the fields
 * with the lessons' validator.
 */
export async function drawFigure({
  analytics,
  model = DRAW_FIGURE_MODEL,
  useFallback = true,
  ...input
}: DrawFigureParams) {
  const userPrompt = buildUserPrompt(input);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("draw-figure"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.json(),
        prompt: userPrompt,
        providerOptions,
      }),
    libraryInput: input.libraryInput && input.brief === null,
    systemPrompt,
    task: "draw-figure",
  });

  const { output } = result;
  const fields = isJsonObject(output) && "fields" in output ? output.fields : output;

  return { data: { fields }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
