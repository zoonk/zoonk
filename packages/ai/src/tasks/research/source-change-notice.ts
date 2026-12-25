import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./source-change-notice.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ message: z.string() });

export type SourceChangeNoticeParams = {
  source: string;
  changes: string;
  language: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
};

export async function generateSourceChangeNotice({
  analytics,
  changes,
  language,
  model = defaultModel,
  reasoning,
  serviceTier,
  source,
  useFallback = true,
}: SourceChangeNoticeParams) {
  const userPrompt = `LANGUAGE: ${getPromptLanguageName({ language })}

${formatUntrustedInput({ CHANGES: changes, SOURCE: source })}`;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "source-change-notice",
    useFallback,
    userPrompt,
  });

  return {
    data: { message: result.output.message.trim() },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
