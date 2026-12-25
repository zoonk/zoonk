import { type FlexibleSchema, type ModelMessage, Output, generateText } from "ai";
import { type PromptTrainingInput } from "../../data-protection";
import { type TaskGenerationInput, runTaskGeneration } from "../../provenance/run-task-generation";
import {
  type FallbackModel,
  type Reasoning,
  type ServedSpeed,
  type ServiceTier,
  buildProviderOptions,
} from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "./filtered-answer";

type PromptFile = { data: string | Uint8Array; mediaType: string };

export type ObjectTaskInput<TOutput> = TaskGenerationInput &
  PromptTrainingInput & {
    abortSignal?: AbortSignal;
    fallbackModels: readonly FallbackModel[];
    file?: PromptFile;
    model: string;
    reasoning?: Reasoning;
    schema: FlexibleSchema<TOutput>;
    serviceTier: ServiceTier | undefined;
    speed?: ServedSpeed;
    useFallback: boolean;
    userPrompt: string;
    /** The text the prompt's version comes from, when what's sent varies per call. */
    versionedPrompt?: string;
  };

function toPrompt({
  file,
  userPrompt,
}: {
  file?: PromptFile;
  userPrompt: string;
}): string | ModelMessage[] {
  if (!file) {
    return userPrompt;
  }

  return [
    {
      content: [
        { text: userPrompt, type: "text" },
        { data: file.data, mediaType: file.mediaType, type: "file" },
      ],
      role: "user",
    },
  ];
}

/** One model call that answers with an object. An answer cut off or filtered before one throws. */
export async function runObjectTask<TOutput>({
  abortSignal,
  fallbackModels,
  file,
  model,
  reasoning,
  schema,
  serviceTier,
  speed,
  systemPrompt,
  useFallback,
  userPrompt,
  versionedPrompt = systemPrompt,
  ...run
}: ObjectTaskInput<TOutput>) {
  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier,
    speed,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    ...run,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          abortSignal,
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: toPrompt({ file, userPrompt }),
          providerOptions,
          reasoning,
        }),
      ),
    systemPrompt: versionedPrompt,
  });

  failFilteredAnswer(result);

  return { provenance, result };
}
