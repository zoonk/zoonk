import "server-only";
import { type ModelMessage, generateText } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import {
  type FallbackModel,
  type Reasoning,
  type ServiceTier,
  buildProviderOptions,
} from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";

export type DrawnTurn = {
  /** PNG pictures the turn is about, before its words. */
  images?: readonly Uint8Array[];
  role: "assistant" | "user";
  text: string;
};

/** What every call of a drawn lesson takes from its run. */
export type DrawnCallContext = {
  analytics?: AiGenerationContext;
  /** The lesson is shared, so its prompt holds only the library's own content and public documents. */
  libraryInput: boolean;
  /** An eval tries other models at the same call; a lesson takes each task's own. */
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

function toMessage({ images = [], role, text }: DrawnTurn): ModelMessage {
  if (role === "assistant") {
    return { content: text, role };
  }

  return {
    content: [
      ...images.map((data) => ({ data, mediaType: "image/png", type: "file" as const })),
      { text, type: "text" },
    ],
    role,
  };
}

/** One answer in a short conversation, as text: a drawing's program doesn't fit in JSON without errors. */
export async function runDrawnCall({
  analytics,
  fallbackModels = [],
  libraryInput,
  model,
  reasoning,
  serviceTier,
  systemPrompt,
  task,
  turns,
  useFallback = fallbackModels.length > 0,
}: DrawnCallContext & {
  fallbackModels?: readonly FallbackModel[];
  model: string;
  reasoning: Reasoning;
  systemPrompt: string;
  task: string;
  turns: readonly DrawnTurn[];
}) {
  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          messages: turns.map((turn) => toMessage(turn)),
          model,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput,
    systemPrompt,
    task,
  });

  failFilteredAnswer(result);

  return {
    provenance,
    systemPrompt,
    text: result.text,
    usage: result.usage,
    userPrompt: turns.map(({ text }) => text).join("\n\n"),
  };
}
