import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import prompt from "./check-screen-figure.prompt.md";
import { type DrawnForm } from "./figure-forms";

const checkSchema = z.object({ contradiction: z.string().nullable() });

const chartPair = z.object({ expected: z.number(), input: z.number(), reading: z.string() });
export type ChartPair = z.infer<typeof chartPair>;
function checkSchemaFor(readings?: string[]) {
  if (!readings?.length) {
    return checkSchema;
  }

  const pair = chartPair.extend({ reading: z.enum(readings) });
  return checkSchema.extend({ pairs: z.array(pair) });
}

const CHECK_SCREEN_FIGURE_MODEL = "openai/gpt-6.1-terra";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

type CheckScreenFigureInput = {
  form: DrawnForm;
  figureAtStart: string;
  language: string;
  readings?: string[];
  screen: string;
};

export type CheckScreenFigureParams = CheckScreenFigureInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function buildUserPrompt(input: CheckScreenFigureInput): string {
  return `LANGUAGE: ${getPromptLanguageName({ language: input.language })}

${formatUntrustedInput({ FIGURE_AT_START: input.figureAtStart, SCREEN: input.screen })}`;
}

export async function checkScreenFigure({
  analytics,
  model = CHECK_SCREEN_FIGURE_MODEL,
  useFallback = true,
  ...input
}: CheckScreenFigureParams) {
  const userPrompt = buildUserPrompt(input);

  const systemPrompt = selectPromptVariants({
    template: prompt,
    variants: {
      chart: input.form === "chart",
      code: input.form === "code",
      timeline: input.form === "timeline",
    },
  });

  const { provenance, result } = await runObjectTask<{
    contradiction: string | null;
    pairs?: ChartPair[];
  }>({
    analytics,
    fallbackModels,
    model,
    schema: checkSchemaFor(input.readings),
    serviceTier: taskServiceTier("check-screen-figure"),
    systemPrompt,
    task: "check-screen-figure",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
